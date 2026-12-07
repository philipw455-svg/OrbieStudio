'use strict';

const fs = require('fs');
const path = require('path');
const { createHash, randomUUID } = require('crypto');

const kinds = ['Game direction', 'Character', 'World and level', 'Story and quest', 'Gameplay', 'UI and UX', 'Art and animation', 'Audio', 'Systems', 'Playtest and QA', 'Release', 'Other'];
const formats = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'md', 'txt', 'pdf', 'mp4', 'webm', 'wav', 'mp3', 'ogg'];
const isImage = file => /\.(png|jpe?g|webp|gif)$/i.test(file);
const clean = (value, max) => String(value ?? '').trim().slice(0, max);
const idPattern = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/;

function digest(file) {
  const hash = createHash('sha256');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(file, 'r');
  try {
    let size;
    while ((size = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, size));
    return hash.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

function directory(project, id) {
  if (id && !idPattern.test(id)) throw new Error('Unknown review item.');
  const root = path.join(project.path, '.orbie', 'reviews');
  const dir = id ? path.join(root, id) : root;
  for (let current = dir; current !== project.path; current = path.dirname(current)) {
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw new Error('Review storage must use regular project folders.');
  }
  return dir;
}

function createReviews(writeJSON) {
  const save = (project, item) => writeJSON(path.join(directory(project, item.id), 'item.json'), item);
  function list(project) {
    const root = directory(project);
    if (!fs.existsSync(root)) return [];
    return fs.readdirSync(root, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && idPattern.test(entry.name))
      .map(entry => load(project, entry.name))
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  function load(project, id) {
    const file = path.join(directory(project, id), 'item.json');
    if (!id || !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error('Unknown review item.');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  function create(project, input) {
    const title = clean(input.title, 120);
    const brief = clean(input.brief, 8000);
    if (!title || !brief || !kinds.includes(input.kind)) throw new Error('Enter a name and brief, and choose a type of work.');
    const item = { id: randomUUID(), title, kind: input.kind, brief, assignee: input.assignee, createdAt: Date.now(), feedback: [], revisions: [] };
    save(project, item);
    fs.mkdirSync(path.join(directory(project, item.id), 'submission'), { recursive: true });
    return item;
  }
  function submit(project, id, files, notes) {
    const item = load(project, id);
    if (files === null) {
      const inbox = path.join(directory(project, id), 'submission');
      if (!fs.lstatSync(inbox, { throwIfNoEntry: false })?.isDirectory()) throw new Error('The submission folder is missing.');
      files = fs.readdirSync(inbox, { withFileTypes: true }).filter(f => f.isFile() && formats.includes(path.extname(f.name).slice(1).toLowerCase())).map(f => path.join(inbox, f.name));
    }
    notes = clean(notes, 8000);
    if (!Array.isArray(files) || !files.length || files.length > 12) throw new Error('Add between 1 and 12 files per revision.');
    const sources = files.map(file => {
      const ext = path.extname(file).toLowerCase();
      const stat = path.isAbsolute(file) && fs.lstatSync(file, { throwIfNoEntry: false });
      if (!stat?.isFile() || !formats.includes(ext.slice(1)) || stat.size > (isImage(file) ? 12 : 200) * 1024 * 1024) {
        throw new Error('Choose supported files under 12 MB per image or 200 MB per other file.');
      }
      return file;
    });
    return storeRevision(project, item, notes, sources.map(source => ({
      name: path.basename(source), write: target => fs.copyFileSync(source, target),
    })));
  }
  function storeRevision(project, item, notes, sources, generation) {
    const dir = directory(project, item.id);
    const revision = { id: randomUUID(), number: item.revisions.length + 1, notes, createdAt: Date.now(), files: [], generation };
    const output = path.join(dir, revision.id);
    fs.mkdirSync(output);
    try {
      for (const [index, source] of sources.entries()) {
        const name = source.name.replace(/[^\w .()-]/g, '_').slice(-120);
        const target = path.join(output, `${index + 1}-${name}`);
        source.write(target);
        revision.files.push({ name, path: path.relative(project.path, target), image: isImage(name), digest: digest(target) });
      }
      item.revisions.push(revision);
      save(project, item);
    } catch (error) {
      for (const name of fs.readdirSync(output)) fs.unlinkSync(path.join(output, name));
      fs.rmdirSync(output);
      throw error;
    }
    return item;
  }
  function feedback(project, input, send) {
    const item = load(project, input.id);
    const text = clean(input.text, 4000);
    if (!text) throw new Error('Enter a message first.');
    const revision = item.revisions.find(entry => entry.id === input.revision);
    const file = revision?.files[input.file];
    const pin = file?.image && [input.x, input.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100)
      ? { file: input.file, x: input.x, y: input.y } : null;
    const entry = { text, revision: revision?.id, pin, at: Date.now() };
    const folder = path.join(directory(project, item.id), 'submission');
    const guide = [
      `Design review for ${item.title} (${item.kind}).`, `Brief: ${item.brief}`,
      revision ? `Reviewing revision ${revision.number}. Files: ${revision.files.map(f => f.path).join(', ')}.` : '',
      pin ? `Feedback pin on ${file.path}: ${pin.x.toFixed(1)}% from left, ${pin.y.toFixed(1)}% from top.` : '',
      `Owner message: ${text}`,
      `Start your reply with [Review ${item.id}] so the owner can see it with this work.`,
      `For the next review, put only the current proposal in "${folder}" as supported images, Markdown, PDF, video or audio. Include review notes in Markdown as needed. Tell the owner when it is ready. Stay in design review until the owner explicitly releases an approved revision for implementation.`,
    ].filter(Boolean).join('\n');
    send(item.assignee, guide);
    item.feedback.push(entry);
    save(project, item);
    return item;
  }
  function approve(project, id, revisionId) {
    const item = load(project, id);
    const revision = item.revisions.at(-1);
    if (!revision || revision.id !== revisionId) throw new Error('Only the latest revision can be approved.');
    if (revision.approvedAt) return item;
    verify(project, item, revision);
    revision.approvedAt = Date.now();
    save(project, item);
    return item;
  }
  function handoff(project, input, send) {
    const item = load(project, input.id);
    const revision = item.revisions.at(-1);
    if (!revision?.approvedAt || revision.id !== input.revision) throw new Error('Approve the latest revision before sending it to build.');
    if (revision.handoff) return item;
    const folder = path.join(directory(project, item.id), revision.id);
    if (!fs.lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Error('The approved revision folder is missing.');
    verify(project, item, revision);
    const manifest = path.join(folder, 'HANDOFF.md');
    const brief = [
      `# ${item.title}\n`, `Type: ${item.kind}`, `Approved revision: ${revision.number}`,
      `\n## Brief\n${item.brief}`, `\n## Approved notes\n${revision.notes || 'See the approved files.'}`,
      '\n## Approved files', ...revision.files.map(f => `- ${f.path}`),
      '\n## Delivery\nImplement the approved scope. Ask the owner about unresolved decisions. Provide a playable demonstration, screenshots, or test output appropriate to the work.',
    ].join('\n');
    const existing = fs.lstatSync(manifest, { throwIfNoEntry: false });
    if (existing && (!existing.isFile() || fs.readFileSync(manifest, 'utf8') !== brief)) throw new Error('The handoff file was changed.');
    if (!existing) fs.writeFileSync(manifest, brief, { flag: 'wx' });
    send(input.to, `The owner released version ${revision.number} of "${item.title}" for implementation. Read the approved handoff at "${manifest}".`);
    revision.handoff = { to: input.to, at: Date.now() };
    save(project, item);
    return item;
  }
  function artifact(project, id, revisionId, index) {
    const revision = load(project, id).revisions.find(entry => entry.id === revisionId);
    const file = revision?.files[index];
    if (!file || !idPattern.test(revision.id)) throw new Error('Unknown review file.');
    const folder = path.join(directory(project, id), revision.id);
    if (!fs.lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Error('The revision folder is missing.');
    const full = path.join(folder, path.basename(file.path));
    if (!fs.lstatSync(full, { throwIfNoEntry: false })?.isFile()) throw new Error('The review file is missing.');
    return full;
  }
  function verify(project, item, revision) {
    revision.files.forEach((file, index) => {
      if (digest(artifact(project, item.id, revision.id, index)) !== file.digest) throw new Error('A review file changed. Submit it as a new revision for approval.');
    });
  }
  async function generate(project, input, render, model) {
    const item = load(project, input.id);
    const prompt = clean(input.prompt, 8000);
    if (!prompt) throw new Error('Describe the image or changes first.');
    const context = `Review: ${item.title} (${item.kind})\nProject brief: ${item.brief}\n`;
    const notes = { model, prompt, size: input.size };
    let reference;
    let sources = [];
    let requestPrompt = context + '\nImage direction: ' + prompt;
    if (input.revision) {
      const revision = item.revisions.find(entry => entry.id === input.revision);
      const file = revision?.files[input.file];
      const ext = path.extname(file?.name || '').slice(1).toLowerCase();
      if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) throw new Error('Choose a PNG, JPEG, or WebP image to edit.');
      verify(project, item, revision);
      const bytes = fs.readFileSync(artifact(project, item.id, revision.id, input.file));
      reference = { bytes, type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext), name: file.name };
      notes.source = { revision: revision.number, file: file.name };
      const pins = item.feedback.filter(entry => entry.revision === revision.id && entry.pin?.file === input.file);
      requestPrompt = context + '\nEdit the supplied image. Preserve details outside the requested change.\n' +
        pins.slice(-5).map(entry => `Prior pinned feedback at ${Math.round(entry.pin.x)}% from left and ${Math.round(entry.pin.y)}% from top: ${entry.text.slice(0, 600)}\n`).join('') +
        '\nApply this request: ' + prompt;
      sources = revision.files.map((entry, index) => ({ name: entry.name, write: target => {
        const original = artifact(project, item.id, revision.id, index);
        if (digest(original) !== entry.digest) throw new Error('A source file changed during generation.');
        fs.copyFileSync(original, target);
      } }));
    }
    const image = await render({ prompt: requestPrompt, size: input.size, reference });
    const output = { name: 'generated-art.png', write: target => fs.writeFileSync(target, image) };
    if (reference) sources[input.file] = output;
    else sources.push(output);
    return storeRevision(project, load(project, item.id), (reference ? `Edit of revision ${notes.source.revision}.\n\n` : '') + prompt, sources, notes);
  }
  function reply(project, response) {
    const match = /^\[Review ([a-f\d-]+)\]\s*/.exec(response.text);
    if (!match || !idPattern.test(match[1])) return;
    const item = load(project, match[1]);
    if (response.agentId !== item.assignee) return;
    const text = response.text.slice(match[0].length).trim();
    if (!text) return;
    item.feedback.push({ text, at: response.at, author: response.agentName });
    save(project, item);
  }
  return { list, create, submit, feedback, approve, handoff, artifact, reply, generate };
}

module.exports = { createReviews, kinds, formats };

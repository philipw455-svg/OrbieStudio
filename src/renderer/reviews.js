'use strict';

function reviewButton(label, click, primary = false) {
  return h('button', { type: 'button', class: 'btn' + (primary ? ' primary' : ''), text: label, on: { click } });
}

function pageReviews(ws) {
  if (!ws) return [head('Reviews'), needGame('Review items belong to a project.')];
  const body = h('div', { text: 'Loading reviews…' });
  D.reviews(ws.key).then(({ items, kinds }) => {
    function render() {
      const selected = items.find(item => item.id === ws.selectedReview) || items[0];
      const sidebar = h('aside', { class: 'gcard review-list' },
        ws.team?.agents.length ? reviewButton('New review', create, true) : h('p', { class: 'hint', text: 'Set up a team in Studio to assign review work.' }),
        ...items.map(item => {
          const latest = item.revisions.at(-1);
          const status = latest?.handoff ? 'Sent to build' : latest?.approvedAt ? 'Approved' : latest ? 'In review' : 'Draft';
          const button = reviewButton(item.title, () => { ws.selectedReview = item.id; render(); });
          button.setAttribute('aria-pressed', String(item === selected));
          return h('div', { class: 'review-list-item' }, button, h('span', { class: 'hint', text: `${item.kind} · ${status}` }));
        }));
      put(body, h('div', { class: 'review-layout' }, sidebar,
        selected ? reviewDetail(ws, selected, update) : h('section', { class: 'gcard empty' }, h('h2', { text: 'No reviews yet' }),
          h('p', { text: 'Create a review for a design, playable sequence, or piece of work you want to see before it goes into the game.' }))));
    }
    function update(item) {
      const index = items.findIndex(entry => entry.id === item.id);
      if (index < 0) items.unshift(item);
      else items[index] = item;
      ws.selectedReview = item.id;
      render();
    }
    function create() {
      const title = h('input', { class: 'input', maxlength: '120' });
      const brief = h('textarea', { class: 'input', rows: '5', maxlength: '8000' });
      const type = select(kinds.map(kind => [kind, kind]), kinds[0]);
      const agent = select(ws.team.agents.map(a => [a.id, a.name]), ws.team.agents[0].id);
      modal({
        title: 'New review',
        body: h('div', null, reviewField('Name', title), reviewField('Type of work', type), reviewField('Assigned agent', agent), reviewField('Brief and what to show', brief)),
        actions: [{ label: 'Cancel' }, { label: 'Create review', primary: true, onClick: async () => {
          const item = await D.createReview(ws.key, { title: title.value, kind: type.value, assignee: agent.value, brief: brief.value });
          update(item);
        } }],
      });
    }
    render();
  }).catch(error => put(body, h('p', { class: 'gcard', text: error.message })));
  return [head('Reviews', ws.name), body];
}

function reviewField(label, control) {
  return h('label', { class: 'field' }, h('span', { text: label }), control);
}

function reviewDetail(ws, item, update) {
  const agent = agentById(ws, item.assignee);
  const latest = item.revisions.at(-1);
  const chosen = item.revisions.find(r => r.id === ws.reviewRevision) || latest;
  const previous = chosen && item.revisions[chosen.number - 2];
  const base = { id: item.id, revision: chosen?.id };
  const actions = h('div', { class: 'ac-acts' });
  const message = h('textarea', { class: 'input', rows: '3', maxlength: '4000', placeholder: 'Describe what to explore or change' });
  const pinLabel = h('span', { class: 'hint' });
  let pin = null;
  let busy = false;
  async function run(operation) {
    if (busy) return;
    busy = true;
    try {
      const result = await safely(operation);
      if (result) update(result);
    } finally {
      busy = false;
    }
  }
  const reviewNotes = h('textarea', { class: 'input', rows: '2', maxlength: '8000', placeholder: 'What should the reviewer look for?' });
  const submit = (fromAgent) => run(async () => {
    const result = await D.submitReview(ws.key, { id: item.id, notes: reviewNotes.value, fromAgent });
    if (result) ws.reviewRevision = result.revisions.at(-1).id;
    return result;
  });
  const revisions = chosen ? select(item.revisions.map(r => [r.id, `Revision ${r.number}${r.approvedAt ? ' · Approved' : ''}${r.handoff ? ' · Sent to build' : ''}`]), chosen.id) : null;
  revisions?.addEventListener('change', () => { ws.reviewRevision = revisions.value; update(item); });
  if (chosen && chosen === latest && !chosen.approvedAt) {
    actions.append(reviewButton('Approve revision', () => run(async () => {
      if (await confirmBox('Approve this revision?', `Revision ${chosen.number} of ${item.title} will be recorded as approved.`, 'Approve')) return D.approveReview(ws.key, base);
    }), true));
  }
  const builders = (ws.team?.agents || []).filter(a => (a.command || 'claude').trim() === 'claude');
  if (chosen === latest && chosen?.approvedAt && !chosen.handoff && builders.length) {
    const target = select(builders.map(a => [a.id, a.name]), builders.find(a => /build|engineering|programmer/i.test(a.role))?.id || builders[0].id);
    actions.append(reviewField('Claude build agent', target), reviewButton('Send to build', () => run(async () => {
      if (await confirmBox('Send approved work to build?', `Release revision ${chosen.number} of ${item.title} to ${agentById(ws, target.value).name}.`, 'Send to build in Claude')) {
        return D.releaseReview(ws.key, { ...base, to: target.value });
      }
    }), true));
  }
  const choosePin = (file, x, y) => {
    pin = { file, x, y };
    pinLabel.textContent = `Pinned on ${chosen.files[file].name} at ${Math.round(x)}%, ${Math.round(y)}%`;
    message.focus();
  };
  return h('div', { class: 'review-detail' },
    h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: item.title }), h('span', { class: 'chip', text: item.kind })),
      h('p', { class: 'review-text', text: item.brief }),
      h('p', { class: 'hint', text: agent ? `Assigned to ${agent.name}` : 'Assigned agent is no longer on the team' })),
    h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: 'Revisions' }), revisions),
      chosen ? h('div', { class: previous ? 'review-compare' : '' },
        previous ? reviewRevisionCard(ws, item, previous) : null,
        reviewRevisionCard(ws, item, chosen, choosePin, index => openReviewImageDialog(ws, item, chosen, index, update))) : h('p', { class: 'hint', text: 'Send the brief to the agent, generate an image, or add the first review files.' }),
      actions,
      h('div', { class: 'ac-acts' }, reviewButton('Generate image', () => openReviewImageDialog(ws, item, null, null, update), true)),
      reviewField('New revision notes', reviewNotes),
      h('div', { class: 'ac-acts' }, reviewButton('Choose review files', () => submit(false)), reviewButton('Import agent files', () => submit(true)))),
    h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: 'Feedback' }),
      reviewButton('Refresh replies', () => run(async () => (await D.reviews(ws.key)).items.find(entry => entry.id === item.id)))),
      ...item.feedback.map(entry => h('div', { class: 'review-message' },
        h('span', { class: 'hint', text: `${entry.author || 'You'} · ${hhmm(entry.at)}${entry.revision ? ` · Revision ${item.revisions.find(r => r.id === entry.revision)?.number}` : ''}` }),
        h('p', { class: 'review-text', text: entry.text }))),
      reviewField(agent ? `Message ${agent.name}` : 'Message assigned agent', message),
      h('div', { class: 'ac-acts' }, pinLabel, reviewButton('Clear pin', () => { pin = null; pinLabel.textContent = ''; }),
        reviewButton('Send message', () => run(() => D.reviewFeedback(ws.key, { ...base, ...pin, text: message.value })), true))));
}

async function openReviewImageDialog(ws, item, revision, file, update) {
  const connection = await safely(() => D.reviewImageStatus(ws.key));
  if (!connection) return;
  const providerName = connection.provider === 'gemini' ? 'Gemini' : 'OpenAI';
  const prompt = h('textarea', { class: 'input', rows: '5', maxlength: '8000', placeholder: revision ? 'Describe the change and what to keep' : 'Describe what you want to see' });
  const size = select([['1024x1024', 'Square'], ['1536x1024', 'Landscape'], ['1024x1536', 'Portrait']], revision?.generation?.size || '1024x1024');
  const key = h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false' });
  const state = h('p', { class: 'hint', role: 'status' }, providerName + ' bills image generation to the API account. Each request saves one new review revision.');
  modal({
    title: revision ? `Edit ${revision.files[file].name}` : 'Generate a review image',
    body: h('div', null,
      reviewField(revision ? 'Changes to make' : 'Image direction', prompt),
      reviewField('Image shape', size),
      reviewField(providerName + (connection.connected ? ' API key replacement (optional)' : ' project API key (saved for 30 days)'), key),
      revision ? h('p', { class: 'hint', text: 'The selected image and its pinned feedback guide the edit. Other files in the revision carry forward.' }) : null,
      state),
    actions: [{ label: 'Close' }, { label: revision ? 'Generate edit' : 'Generate', primary: true, onClick: async () => {
      if (!prompt.value.trim()) throw new Error('Enter an image direction first.');
      if (key.value.trim()) {
        await D.setReviewImageKey(ws.key, connection.provider, key.value);
        key.value = '';
      }
      state.textContent = 'Generating image…';
      try {
        const result = await D.generateReviewImage(ws.key, { id: item.id, revision: revision?.id, file, prompt: prompt.value, size: size.value });
        ws.reviewRevision = result.revisions.at(-1).id;
        update(result);
        if (S.page === 'reviews' && activeWs()?.key === ws.key) drawPage();
        toast('Image saved as a new review revision.');
      } catch (error) {
        state.textContent = 'The image was not saved. You can retry or replace the key.';
        throw error;
      }
    } }],
  });
}

function reviewRevisionCard(ws, item, revision, onPin, onEdit) {
  const card = h('article', { class: 'review-revision' },
    h('h3', { text: `Revision ${revision.number}` }),
    revision.notes ? h('p', { class: 'review-text', text: revision.notes }) : null);
  for (const [index, file] of revision.files.entries()) {
    const preview = h('div', { class: 'review-file' }, h('span', { class: 'hint', text: file.name }));
    card.append(preview);
    if (file.image) {
      if (onEdit && /\.(png|jpe?g|webp)$/i.test(file.name)) preview.append(reviewButton('Edit image', () => onEdit(index)));
      D.previewReviewFile(ws.key, item.id, revision.id, index).then(src => {
        const img = h('img', { src, alt: file.name });
        const frame = h('div', { class: 'review-image' }, img);
        if (onPin) {
          img.title = 'Click to pin feedback';
          img.classList.add('review-pinnable');
          img.addEventListener('click', e => {
            const box = img.getBoundingClientRect();
            onPin(index, 100 * (e.clientX - box.left) / box.width, 100 * (e.clientY - box.top) / box.height);
          });
        }
        for (const entry of item.feedback) {
          if (entry.revision !== revision.id || entry.pin?.file !== index) continue;
          frame.append(h('span', { class: 'review-pin', title: entry.text, style: { left: entry.pin.x + '%', top: entry.pin.y + '%' } }));
        }
        preview.append(frame);
      }).catch(error => preview.append(h('p', { class: 'hint', text: error.message })));
    } else if (/\.(md|txt)$/i.test(file.name)) {
      const doc = h('div', { class: 'md' });
      preview.append(doc);
      D.previewReviewFile(ws.key, item.id, revision.id, index).then(text => {
        if (/\.md$/i.test(file.name)) renderMd(doc, text);
        else doc.textContent = text;
      }).catch(error => { doc.textContent = error.message; });
    } else {
      preview.append(reviewButton('Show in folder', () => safely(() => D.revealReviewFile(ws.key, item.id, revision.id, index))));
    }
  }
  return card;
}

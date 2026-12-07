// Orbie Studio: the New game flow (folder, files, workflow quiz, start) and the Mockup approval screen.
'use strict';

const NG = { step: 0, key: null, q: 0, answers: {}, idea: '', lists: null, saving: false };
const IDEA_LIMIT = 12000;
const SLOTS = [
  ['story', 'Story script or book', 'Text, Markdown, PDF, Word or EPUB'],
  ['art', 'Art board', 'Pictures or a PDF'],
  ['map', 'Map overview', 'One picture of the whole map'],
  ['characters', 'Main character designs', 'Pictures of each main character'],
];
// The workflow quiz. The Head Supervisor follows these answers when it decides for the owner.
// Question 1 sets the platform. A row with a third item shows only when that item is true for the platform.
const PLATFORMS = { steam: 'Steam (PC)', roblox: 'Roblox', web: 'Web browser' };
const ENGINE_LABELS = { unreal: 'Unreal Engine', unity: 'Unity', godot: 'Godot' };
const UNDECIDED = 'Not decided yet';
const PHASES_Q = 'How does the team work through the game?';
const ENGINE_Q = 'Which engine builds the Steam game?', ART_Q = 'Who makes the artwork?', BUDGET_Q = 'How much may the team spend on art and paid tools for this game without asking you?';
const rbx = (p) => p === 'roblox', notRbx = (p) => p !== 'roblox', steam = (p) => p === 'steam', other = (p) => p !== 'roblox' && p !== 'steam';
const QUIZ = [
  ['Where does the game ship?', [...Object.values(PLATFORMS), UNDECIDED]],
  ['What kind of Roblox game is it?', ['Simulator or tycoon', 'Obby or platformer', 'Role-play or social', 'Story or adventure', 'Fighting or PvP', 'Horror'], rbx],
  [ENGINE_Q, [...Object.values(ENGINE_LABELS), 'Let the team recommend one'], steam],
  ['What kind of game is it?', ['Platformer', 'Role-playing or adventure', 'Shooter or fighting', 'Open world or survival', 'Puzzle', 'Simulation or strategy', 'Horror'], notRbx],
  ['How big is the game?', ['Small: 2 to 5 hours of play', 'Medium: 10 to 20 hours', 'Large: 40 hours or more', 'Endless: built to replay'], steam],
  ['Who plays the game?', ['Kids under 13', 'Teens from 13 to 17', 'Adults', 'All ages']],
  ['How long is one play session?', ['About 5 minutes', 'About 15 minutes', '30 minutes or more']],
  ['Which devices come first?', ['Phone first', 'PC first', 'Phone, tablet, PC and console equally'], rbx],
  ['Which controls come first?', ['Mouse and keyboard', 'Controller', 'Both, ready for Steam Deck'], steam],
  ['Which devices come first?', ['PC', 'Phone and tablet', 'Console', 'Web browser', 'PC and console equally'], other],
  ['How does the game earn Robux?', ['Game passes', 'Developer products', 'Game passes and developer products', 'No sales at launch'], rbx],
  ['How does the game earn money?', ['One-time purchase', 'One-time purchase plus DLC', 'Free with in-game purchases', 'Free with ads', 'No sales at launch'], notRbx],
  ['How does it launch on Steam?', ['A free demo first, then the full game', 'Early Access', 'Full release on day one'], steam],
  ['Which Steam features come at launch?', ['Achievements and cloud saves', 'Achievements, cloud saves and trading cards', 'All of that plus Workshop mods', 'None at launch'], steam],
  ['How many players share one server?', ['1 player', '2 to 8 players', '9 to 20 players', 'More than 20 players'], rbx],
  ['How many players play together?', ['1 player', '2 to 4 players', 'Many players online'], notRbx],
  ['Which art style fits?', ['Bright cartoon', 'Low poly', 'Stylized 3D', 'Realistic', 'Pixel art or hand-drawn 2D', 'Match my art board exactly']],
  [ART_Q, ['Local ComfyUI on this PC (free, needs a strong graphics card)', 'OpenAI image API (paid)', 'Higgsfield (paid credits)', 'I make the pictures myself']],
  [BUDGET_Q, ['Nothing: free tools only', 'Up to $25', 'Up to $100', 'Up to $500']],
  ['What may the Head Supervisor decide alone at night?', ['Small details only', 'Most things: code, art details and numbers', 'Everything except publishing and spending past the budget']],
  ['When two goals clash, which goal wins?', ['Fun first', 'Looks first', 'Speed first', 'Safety and quality first']],
  ['How must an agent prove finished work?', ['A screenshot', 'A test result', 'A screenshot and a test result']],
  ['What is the first goal?', ['The story and the 12-picture mockup', 'A playable first level (vertical slice)', 'A full first release']],
  [PHASES_Q, ['In 14 phases, one at a time, with your approval between them', 'In one go: the lead decides the order']],
  ['Which other rule must the team always follow?', []],
];
// The platform of an answer. A typed answer counts too ("a roblox obby", "unreal"); a PC engine means Steam; anything unknown is 'none'.
const ngPlat = (a) => { const s = String(a || '').toLowerCase(); return s.includes('roblox') ? 'roblox' : s.includes('steam') || /unity|unreal|godot/.test(s) ? 'steam' : s.includes('web') ? 'web' : 'none'; };
const ngAns = (q) => String(NG.answers[QUIZ.findIndex(r => r[0] === q)] || '');
// The engine key for the team: Roblox and web are their own engines; a Steam game uses the engine answer, or 'none' until it is chosen.
const ngEngine = () => { const p = ngPlat(NG.answers[0]); if (p !== 'steam') return p; const s = (ngAns(ENGINE_Q) + ' ' + String(NG.answers[0] || '')).toLowerCase(); return Object.keys(ENGINE_LABELS).find(k => s.includes(k)) || 'none'; };
// The questions that fit the platform answer, as places in QUIZ. Answers stay stored by that place.
const ngVis = () => { const p = ngPlat(NG.answers[0]); return QUIZ.map((r, i) => i).filter(i => !QUIZ[i][2] || QUIZ[i][2](p)); };
const ngDone = () => ngVis().map(i => ({ q: QUIZ[i][0], a: NG.answers[i] || '' }));
// Who makes the pictures: '' means the owner does.
const ngArt = () => { const a = ngAns(ART_Q); return !a || /myself/i.test(a) ? '' : a; };
function goNewGame() { NG.step = 0; NG.q = 0; NG.answers = {}; NG.idea = ''; NG.lists = null; const ws = activeWs(); NG.key = ws ? ws.key : null; S.page = 'newgame'; paintPage(); }
function ngWs() { return NG.key ? wsByKey(NG.key) : null; }
function ngGo(step) { NG.step = step; drawPage(); }
function stepper(now) {
  const names = ['Folder', 'Idea & sources', 'Workflow quiz', 'Start'];
  return h('ol', { class: 'steps' }, names.map((n, i) => h('li', { class: i === now ? 'on' : i < now ? 'done' : '' }, h('span', { text: i < now ? '✓' : String(i + 1) }), n)));
}
async function ngPickFolder() {
  const p = await safely(() => D.pickProject());
  if (!p) return;
  let ws = S.tabs.find(w => w.path.toLowerCase() === p.toLowerCase());
  if (!ws) { const proj = await safely(() => D.openProject(p)); if (!proj) return; ws = makeWs(proj); S.tabs.push(ws); }
  activate(ws.key);
  NG.key = ws.key; NG.lists = null; S.page = 'newgame'; NG.step = 1;
  paintPage();
}
async function ngAdd(ws, slot, paths) {
  const r = await safely(() => paths ? D.intakeAdd(ws.key, slot, paths) : D.intakePick(ws.key, slot));
  if (!r) return;
  NG.lists = r;
  if (r.skipped && r.skipped.length) toast(`Not added: ${r.skipped.join(', ')}. The file type does not fit, or the folder is full.`, 'err');
  drawPage();
}
function dropZone(ws, slot, el) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault(); el.classList.remove('over');
    const paths = [...(e.dataTransfer ? e.dataTransfer.files : [])].map(f => D.pathFor(f)).filter(Boolean);
    if (paths.length) ngAdd(ws, slot, paths); else toast('Drop files from a folder on this PC.', 'err');
  });
  return el;
}
function pageNewGame() {
  const ws = ngWs();
  if (NG.step > 0 && !ws) NG.step = 0;
  if (NG.step === 0) {
    const open = activeWs();
    return [head('New game', 'Step 1 of 4: pick the folder of the game.'), stepper(0),
      h('section', { class: 'gcard empty' }, h('img', { src: 'logo.svg', alt: '' }), h('h2', { text: 'Where does the game live?' }),
        h('p', { text: 'Pick a folder on this PC. An empty folder starts a new game. Orbie Studio copies your files into this folder.' }),
        h('div', { class: 'pacts' }, h('button', { class: 'btn primary big', text: 'Pick the game folder', on: { click: ngPickFolder } }),
          open ? h('button', { class: 'btn big', text: `Use the open game: ${open.name}`, on: { click: () => { NG.key = open.key; NG.lists = null; ngGo(1); } } }) : null))];
  }
  if (NG.step === 1) {
    if (!NG.lists) {
      NG.lists = {};
      const pending = NG.lists;
      D.intakeList(ws.key).then((r) => {
        if (NG.key !== ws.key || NG.lists !== pending) return;
        NG.lists = r;
        if (S.page === 'newgame' && NG.step === 1) drawPage();
      }).catch(() => {});
    }
    const files = (NG.lists && NG.lists.files) || {};
    const idea = h('textarea', { id: 'new-game-idea', class: 'textarea', rows: 4, maxlength: String(IDEA_LIMIT),
      placeholder: 'Describe the world, the player, or what you want them to do.',
      on: { input: (e) => { NG.idea = e.target.value; } } });
    idea.value = NG.idea;
    return [head('New game', `Add a game idea or source files for ${ws.name}.`, h('button', { class: 'btn big', text: 'Back', on: { click: () => ngGo(0) } }),
      h('button', { class: 'btn big', text: Object.values(NG.answers).some(Boolean) ? 'Review setup' : 'Skip quiz', on: { click: () => ngGo(3) } }),
      h('button', { class: 'btn primary big', text: 'Workflow quiz', on: { click: () => ngGo(2) } })), stepper(1),
      h('section', { class: 'gcard' }, h('div', { class: 'field' }, h('label', { for: idea.id, text: 'Game idea (optional)' }), idea)),
      h('div', { class: 'slots' }, SLOTS.map(([slot, title, kinds]) => dropZone(ws, slot, h('section', { class: 'gcard slot' },
        h('div', { class: 'gc-head' }, h('h2', { text: title }), h('span', { class: 'chip' + ((files[slot] || []).length ? ' ok' : ''), text: (files[slot] || []).length ? `${files[slot].length} added` : 'Empty' })),
        h('p', { class: 'ac-note', text: kinds + '. Drop files here.' }),
        (files[slot] || []).length ? h('ul', { class: 'flist' }, files[slot].map(f => h('li', { text: f.name }))) : null,
        h('button', { class: 'btn', text: 'Choose files', on: { click: () => ngAdd(ws, slot) } }))))),
      h('p', { class: 'hint', text: `Orbie Studio copies each file into ${ws.path}, in the folder "source". The Head Supervisor reads the files from there. You can skip a box.` })];
  }
  if (NG.step === 2) {
    const vis = ngVis(), last = vis.length - 1;
    NG.q = Math.min(NG.q, last);
    const qi = vis[NG.q], [q, opts] = QUIZ[qi];
    const cur = NG.answers[qi] || '';
    const input = h('input', { class: 'input', placeholder: opts.length ? 'Or type your own answer' : 'Type your answer. You can leave it empty.', 'aria-label': 'Your own answer', value: opts.includes(cur) ? '' : cur });
    const keep = () => { const v = input.value.trim(); if (v) NG.answers[qi] = v.slice(0, 600); };
    const next = () => { keep(); if (NG.q < last) { NG.q++; drawPage(); } else ngGo(3); };
    const back = () => { keep(); if (NG.q > 0) { NG.q--; drawPage(); } else ngGo(1); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
    return [head('New game', 'Step 3 of 4: the workflow quiz. The Head Supervisor follows your answers.'), stepper(2),
      h('section', { class: 'gcard quiz' }, h('div', { class: 'gc-head' }, h('span', { class: 'lab', text: `Question ${NG.q + 1} of ${vis.length}` }), h('span', { class: 'ubar' }, h('span', { style: { width: ((NG.q + 1) / vis.length * 100).toFixed(0) + '%' } }))),
        h('p', { class: 'qtext', text: q }),
        opts.length ? h('div', { class: 'qopts' }, opts.map((o, i) => h('button', { class: 'opt' + (cur === o ? ' sel' : ''), on: { click: () => { NG.answers[qi] = o; input.value = ''; if (NG.q < last) { NG.q++; drawPage(); } else ngGo(3); } } }, h('span', { class: 'key', text: 'ABCDEFGH'[i] }), o))) : null,
        input,
        h('div', { class: 'ac-acts' }, h('button', { class: 'btn', text: 'Back', on: { click: back } }), h('button', { class: 'btn primary', text: NG.q < last ? 'Next' : 'Finish the quiz', on: { click: next } }), h('button', { class: 'btn ghost', text: 'Skip this question', on: { click: () => { delete NG.answers[qi]; input.value = ''; if (NG.q < last) { NG.q++; drawPage(); } else ngGo(3); } } })))];
  }
  const done = ngDone();
  return [head('New game', `Step 4 of 4: start ${ws.name}.`, h('button', { class: 'btn big', text: 'Edit idea & sources', on: { click: () => ngGo(1) } }),
    h('button', { class: 'btn big', text: 'Edit workflow quiz', on: { click: () => { NG.q = 0; ngGo(2); } } }),
    h('button', { class: 'btn primary big', text: 'Save and open game plan', disabled: NG.saving, on: { click: () => ngFinish(ws, done) } })), stepper(3),
    h('div', { class: 'cols2' },
      h('section', { class: 'gcard' }, h('h2', { text: 'Your workflow' }),
        NG.idea.trim() ? h('p', { class: 'game-idea-summary', text: NG.idea.trim() }) : null,
        done.some(d => d.a) ? h('div', { class: 'plan' }, done.filter(d => d.a).map(d => h('div', { class: 'wrow' }, h('b', { text: d.q }), h('span', { text: d.a })))) :
          h('p', { class: 'hint', text: 'The AI helps you choose a platform. You can add your own art samples in the game plan.' })),
      h('section', { class: 'gcard' }, h('h2', { text: 'What happens next' }),
        h('ol', { class: 'next' }, h('li', { text: 'Orbie Studio saves your idea and quiz answers in WORKFLOW.md.' }),
          h('li', { text: 'Work through Brief, Concept, Art direction, and Playable slice. Choose an AI reviewer in the game plan.' }),
          h('li', { text: 'Answer questions and approve the wording and look before continuing.' }),
          h('li', { text: 'Send the approved slice to a build agent when you’re ready.' })),
        h('p', { class: 'hint', text: 'Publishing, and spending past your budget, always wait for you in person.' })))];
}
async function ngFinish(ws, done) {
  if (NG.saving) return;
  NG.saving = true;
  drawPage();
  try {
    await ngSave(ws, done);
  } finally {
    NG.saving = false;
    if (S.page === 'newgame') drawPage();
  }
}
async function ngSave(ws, done) {
  const pick = done[0] ? done[0].a : '', plat = ngPlat(pick), eng = ngEngine(), art = ngArt();
  const platform = plat === 'steam' ? PLATFORMS.steam + (ENGINE_LABELS[eng] ? ', ' + ENGINE_LABELS[eng] : '') : plat !== 'none' ? PLATFORMS[plat] : pick === UNDECIDED ? '' : pick;
  const ok = await safely(() => D.saveWorkflow(ws.key, { idea: NG.idea, answers: done, platform, art, budget: ngAns(BUDGET_Q) }));
  if (!ok) return;
  if (!ws.team) {
    const fit = await D.presetsFor(ws.key).catch(() => null);
    const proj = await safely(() => D.applyPreset(ws.key, eng === 'roblox' ? 'roblox' : eng !== 'none' ? 'studio' : fit ? fit.best : 'studio', eng));
    if (!proj) return;
    ws.team = proj.team; ws.loops = proj.loops || []; ws.name = proj.name;
    setupBoard(ws); renderSide(ws); renderTabs(); fillComposerTargets(ws); loadLaunchers(ws);
  }
  if (/^In 14 phases/.test(ngAns(PHASES_Q))) { const proj = await safely(() => D.useFullPlan(ws.key)); if (proj) ws.team = proj.team; }
  toast('Workflow saved.');
  openGamePlan();
}
async function sendKickoff(ws) {
  const lead = leadAgent(ws), c = canvasState(ws);
  if (!c.kickoff) return;
  if (!running(ws, lead.id)) { toast(`${lead.name} is not running. Press Launch team first.`, 'err'); return; }
  const r = await safely(() => D.say(ws.key, { to: lead.id, text: c.kickoff }));
  if (r && r.sent && r.sent.length) { delete c.kickoff; ws.save(); toast(`Kickoff sent to ${lead.name}.`); drawPage(); }
}

/* ------------------------------------------------------------------ Mockup approval: 12 pictures and the game direction */

function pageApproval(ws) {
  if (!ws || !ws.team) return [head('Mockup approval', '12 pictures and the game direction.'), needGame('The mockup belongs to the open game.')];
  const lead = leadAgent(ws);
  const dir = h('div', { class: 'md pv-md tall' }, h('p', { class: 'empty-note', text: 'Reading GAME_DIRECTION.md…' }));
  const grid = h('div', { class: 'shots' });
  const count = h('span', { class: 'chip', text: '0 of 12 pictures' });
  D.readFile(ws.key, 'GAME_DIRECTION.md').then((t) => renderMd(dir, t)).catch(() => put(dir, h('p', { class: 'empty-note', text: `${lead.name} did not write GAME_DIRECTION.md yet. Send the kickoff first.` })));
  const fill = (r) => {
    const pics = ((r.files && r.files.mockup) || []).slice(0, 12);
    count.textContent = `${pics.length} of 12 pictures`; count.className = 'chip' + (pics.length >= 12 ? ' ok' : '');
    put(grid, Array.from({ length: 12 }, (_, i) => {
      const f = pics[i];
      const cell = h('div', { class: 'shot' + (f ? '' : ' none') }, h('span', { class: 'sn', text: String(i + 1) }), f ? null : h('span', { text: 'Picture ' + (i + 1) }));
      if (f) D.readImage(ws.key, f.rel).then((src) => { if (typeof src === 'string') cell.append(h('img', { src, alt: 'Mockup picture ' + (i + 1) + ': ' + f.name })); }).catch(() => {});
      return cell;
    }));
  };
  D.intakeList(ws.key).then(fill).catch(() => {});
  const add = async (paths) => { const r = await safely(() => paths ? D.intakeAdd(ws.key, 'mockup', paths) : D.intakePick(ws.key, 'mockup')); if (r) { fill(r); if (r.skipped && r.skipped.length) toast(`Not added: ${r.skipped.join(', ')}`, 'err'); } };
  const change = h('input', { class: 'input', placeholder: 'What must change?', 'aria-label': 'Changes you want' });
  const tell = async (text, okMsg) => { const r = await safely(() => D.say(ws.key, { to: lead.id, text })); if (r) toast(r.sent && r.sent.length ? okMsg : `${lead.name} is not running. Start it first.`, r.sent && r.sent.length ? '' : 'err'); return r && r.sent && r.sent.length; };
  const picsCard = h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: 'Mockup pictures' }), count, h('button', { class: 'btn', text: 'Add pictures', on: { click: () => add() } })),
    grid, h('p', { class: 'hint', text: 'Drop pictures here. The team makes them with the art service in WORKFLOW.md, inside its budget. Without one, make them yourself with the prompts in mockup/PROMPTS.md.' }));
  picsCard.addEventListener('dragover', (e) => { e.preventDefault(); });
  picsCard.addEventListener('drop', (e) => { e.preventDefault(); const paths = [...(e.dataTransfer ? e.dataTransfer.files : [])].map(f => D.pathFor(f)).filter(Boolean); if (paths.length) add(paths); });
  const approveMockup = async () => {
    const plan = await safely(() => D.gamePlan(ws.key));
    if (!plan) return;
    const guided = plan.state.approved.length > 0 || !!plan.state.proposal;
    const message = guided
      ? 'The owner approves these mockup pictures as visual references. Keep the approved game plan as the design source. Build only after the owner explicitly sends the approved playable slice to build.'
      : 'The owner approves the mockup and GAME_DIRECTION.md. Start the build. Follow WORKFLOW.md. Publishing and spending money still wait for the owner in person.';
    const explanation = guided ? 'This approves the pictures as visual references. Send the playable slice from Game plan when it’s ready to build.' :
      `${lead.name} starts the build with the game direction and the pictures.`;
    if (await confirmBox('Approve the mockup?', explanation, 'Approve')) await tell(message, `Approval sent to ${lead.name}.`);
  };
  return [head('Mockup approval', ws.name,
      h('button', { class: 'btn primary big', text: 'Approve the mockup', on: { click: approveMockup } })),
    h('div', { class: 'cols2 appr' }, picsCard,
      h('section', { class: 'gcard' }, h('h2', { text: 'Game direction' }), dir,
        h('form', { class: 'qform', on: { submit: async (e) => { e.preventDefault(); const t = change.value.trim(); if (t && await tell('The owner does not approve the mockup yet. Change this, then ask again: ' + t, `Changes sent to ${lead.name}.`)) change.value = ''; } } }, change, h('button', { class: 'btn', text: 'Ask for changes' }))))];
}

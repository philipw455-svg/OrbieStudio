// Orbie Studio pages: the tab bar and the Home, Previews, Status, Usage, Team and Questions screens.
// The Studio tab is the board with the live terminals (app.js). Every page here shows real data of the open game.
'use strict';

const PAGES = [['home', 'Home'], ['studio', 'Studio'], ['reviews', 'Reviews'], ['previews', 'Previews'], ['status', 'Status'], ['usage', 'Usage'], ['team', 'Team'], ['questions', 'Questions']];
const svg = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${extra || ''}<path d="${d}"></path></svg>`;
const NAV_ICON = {
  home: svg('M3 11l9-7 9 7v9h-6v-6H9v6H3z'),
  studio: svg('M3 4h7v5H3zM14 4h7v5h-7zM14 15h7v5h-7zM10 6.500h4M17.500 9v6'),
  previews: svg('M3 5h18v12H3zM8 21h8M12 17v4'),
  reviews: svg('M4 4h16v16H4zM7 13l3 3 7-8'),
  status: svg('M3 12h4l2-6 4 12 2-6h6'),
  usage: svg('M12 3c3 3 4 6 4 9l2 3-3 1-1 3h-4l-1-3-3-1 2-3c0-3 1-6 4-9z'),
  team: svg('M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 3-5 6-5s6 2 6 5M16 5.200a3 3 0 0 1 0 5.600M17.500 14.300c2 .700 3.500 2.300 3.500 4.700'),
  questions: svg('M4 5h16v11H9l-5 4z'),
  theme: svg('M12 3a9 9 0 1 0 9 9c0-.500 0-1-.100-1.500A6 6 0 0 1 12 3z'),
};
// The five Studio layouts. Each one arranges the live agent terminals on the board.
const LAYOUTS = [
  ['tree', 'Tree', svg('M12 7v4M6 15v-4h12v4M12 11v4', '<circle cx="12" cy="5" r="2"></circle><circle cx="6" cy="17" r="2"></circle><circle cx="12" cy="17" r="2"></circle><circle cx="18" cy="17" r="2"></circle>')],
  ['orbit', 'Orbit', svg('M0 0', '<circle cx="12" cy="12" r="2.500"></circle><ellipse cx="12" cy="12" rx="9.500" ry="5.500" transform="rotate(-20 12 12)"></ellipse>')],
  ['lanes', 'Lanes', svg('M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v12h-4z')],
  ['timeline', 'Timeline', svg('M4 7h9M9 12h11M6 17h8')],
  ['flow', 'Flow', svg('M6 12h3c4 0 3-6 7-6M9 12c4 0 3 6 7 6', '<circle cx="4.500" cy="12" r="1.800"></circle><circle cx="18" cy="6" r="1.800"></circle><circle cx="18" cy="18" r="1.800"></circle>')],
];

/* ------------------------------------------------------------------ agent pictures */

const MASCOTS = [['qa', /\bqa\b|test|security|review/], ['art', /\bart|blender|model|3d|anim/], ['aud', /audio|sound|music/], ['des', /design|writer|story|level/],
  ['eng', /engineer|server|backend|data|builder|studio/], ['prog', /program|gameplay|script|code|develop|luau/], ['mkt', /market/], ['pr', /\bpr\b|press|public/], ['com', /communit/], ['live', /live/], ['sup', /supervis|lead|manager|director/]];
function mascotOf(a, ws) {
  if (!a) return '';
  if (a.lead || (ws && leadAgent(ws) === a)) return 'sup';
  const s = `${a.name || ''} ${a.role || ''} ${a.id || ''}`.toLowerCase();
  for (const [k, re] of MASCOTS) if (re.test(s)) return k;
  return '';
}
function avatar(a, ws, size) {
  const m = mascotOf(a, ws);
  const el = h('span', { class: 'av', 'aria-hidden': 'true', style: { width: size + 'px', height: size + 'px', background: (a && a.color) || '#5b6475', fontSize: Math.max(9, Math.round(size * 0.34)) + 'px' } });
  if (m) el.append(h('img', { src: `av/${m}.svg`, alt: '' }));
  else el.textContent = String((a && a.name) || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return el;
}
function statusPill(st) { return h('span', { class: 'pill s-' + st }, h('span', { class: 'light' }), STATUS_WORD[st] || st); }
function agentNote(ws, a) {
  const c = ws.status[a.id]; const st = c ? c.status : 'off';
  return c && c.note ? c.note : (st === 'working' ? `Working · output ${ago(c.lastOutput)} ago` : st === 'needs' ? 'Waits for your approval' : st === 'resting' ? 'Ready for the next step' : st === 'exited' ? 'Stopped' : (a.role || ''));
}

/* ------------------------------------------------------------------ the tab bar */

S.page = 'home';
const navEl = document.getElementById('navbar');
const pageEl = document.getElementById('page');
function needsCount() { return S.tabs.reduce((n, w) => n + w.inbox.length, 0); }
function renderNav() {
  if (!navEl) return;
  const ws = activeWs();
  const n = needsCount();
  const tabs = h('nav', { class: 'ptabs glassbar', 'aria-label': 'Screens' }, PAGES.map(([id, name]) =>
    h('button', { class: S.page === id ? 'on' : '', 'aria-current': S.page === id ? 'page' : null, on: { click: () => goPage(id) } },
      h('span', { class: 'ni', html: NAV_ICON[id] }), name, id === 'questions' && n ? h('span', { class: 'n', text: n }) : null)));
  const right = h('div', { class: 'pright' });
  if (S.page === 'studio' && ws && ws.team) {
    right.append(h('nav', { class: 'lays glassbar', 'aria-label': 'Studio layout' }, LAYOUTS.map(([id, name, ic]) =>
      h('button', { class: curLayout(ws) === id ? 'on' : '', title: `${name} layout`, 'aria-label': `${name} layout`, html: ic, on: { click: () => setLayout(ws, id) } }))));
  } else {
    right.append(h('button', { class: 'btn primary big', title: 'Start a new game: folder, files and the workflow quiz', text: 'New game', on: { click: goNewGame } }));
  }
  right.append(h('button', { class: 'btn round big', title: 'Choose a theme', 'aria-label': 'Choose a theme', html: NAV_ICON.theme,
    on: { click: (e) => menu(e.currentTarget, [{ head: 'Theme' }, ...THEMES.map(t => ({ label: t.name, sub: t.id === curTheme() ? 'On now' : t.sub, run: () => setTheme(t.id) }))]) } }));
  const left = h('div', { class: 'pleft' }, ws ? h('button', { class: 'game', title: 'Folder menu', on: { click: (e) => menu(e.currentTarget, folderItems(ws)) } }, h('b', { text: ws.name }), h('span', { text: ws.team ? `${ws.team.agents.length} agents` : 'No team yet' })) : h('span', { class: 'game none', text: 'No game is open' }));
  put(navEl, left, tabs, right);
}
function goPage(id) {
  if (!PAGES.some(p => p[0] === id)) return;
  S.page = id;
  paintPage();
}
function paintPage() {
  const ws = activeWs();
  // the Studio has two views: the canvas with the agent cards, and the big view (the board with the live terminals)
  const board = S.page === 'studio' && !!ws && !!ws.team && S.studioView === 'board';
  for (const w of S.tabs) w.el.hidden = !(board && w.key === S.active);
  const wel = document.getElementById('welcome'); if (wel) wel.hidden = true;
  pageEl.hidden = board;
  renderNav();
  if (board) { positionTiles(ws); refitAll(ws); return; }
  drawPage();
}
let dirtyTimer = null;
function pageDirty() {
  clearTimeout(dirtyTimer);
  dirtyTimer = setTimeout(() => {
    renderNav();
    if (pageEl.hidden || ['usage', 'newgame', 'approval', 'reviews', 'gameplan'].includes(S.page)) return;
    if (S.page === 'studio') { const w = activeWs(); if (w && w.team && typeof refreshCanvas === 'function') refreshCanvas(w); return; }
    const f = document.activeElement;
    if (f && pageEl.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return pageDirty(); // never wipe text the owner is typing
    drawPage();
  }, 250);
}
function head(title, lede, ...right) { return h('header', { class: 'phead' }, h('div', null, h('h1', { text: title }), lede ? h('p', { class: 'lede', text: lede }) : null), h('div', { class: 'pacts' }, right)); }
function needGame(what) {
  return h('div', { class: 'gcard empty' }, h('img', { src: 'logo.svg', alt: '' }), h('h2', { text: 'Open a game first' }), h('p', { text: what }),
    h('button', { class: 'btn primary big', text: 'Open project folder', on: { click: openProjectFlow } }));
}
function drawPage() {
  const ws = activeWs();
  const P = { home: pageHome, studio: pageStudio, reviews: pageReviews, previews: pagePreviews, status: pageStatus, usage: pageUsage, team: pageTeam, questions: pageQuestions, newgame: pageNewGame, approval: pageApproval, gameplan: pageGamePlan }[S.page] || pageHome;
  pageEl.className = 'screen page p-' + S.page;
  put(pageEl, h('div', { class: 'page-in' }, P(ws)));
}

/* ------------------------------------------------------------------ the rocket flight: the whole life of a game */

const STOPS = [
  ['Earth', 0, '#4aa3ff', '#1c5fb8'], ['Troposphere', 1e5, '#bfe3ff', '#6fb4f0'], ['Stratosphere', 5e5, '#9fd0ff', '#4d8fe0'], ['Mesosphere', 1e6, '#7fb0ff', '#3b62c8'],
  ['Thermosphere', 2.5e6, '#8f8cff', '#3b3aa8'], ['Exosphere', 5e6, '#6a66d8', '#22215f'], ['Moon', 1e7, '#f1f1f1', '#9a9a9a'], ['Mars', 5e7, '#ff8a5c', '#b3432a'],
  ['Jupiter', 2.5e8, '#f4c58d', '#b97a45'], ['Saturn', 1e9, '#f2dfa5', '#c2a25a'], ['Uranus', 2.5e9, '#a8f0ee', '#4fb6c2'], ['Neptune', 5e9, '#6f8cff', '#2a3fb8'],
  ['Pluto', 1e10, '#e3cdb8', '#8f7763'], ['Alpha Centauri', 2.5e10, '#fff6c8', '#ffc94d'], ['Sirius', 5e10, '#ffffff', '#9fd0ff'], ['Betelgeuse', 1e11, '#ffb199', '#e2493b'],
  ['Milky Way center', 2.5e11, '#f5e9ff', '#8a5aa8'], ['Large Magellanic Cloud', 5e11, '#d8e6ff', '#5f7fd0'], ['Andromeda Galaxy', 1e12, '#ffe9d6', '#a678d8'],
].map(([name, at, c1, c2], i) => ({ name, at, c1, c2, i, kind: i >= 16 ? 'gal' : i >= 13 ? 'star' : i >= 1 && i <= 5 ? 'air' : 'planet' }));
const WARN_AT = 1e9; // Saturn. The app warns here. It never pauses an agent.
const ROCKET = `<svg viewBox="-48 -23 96 46" aria-hidden="true">
  <defs>
    <linearGradient id="flight-hull" x2="0" y2="1">
      <stop stop-color="#f8fbff"/><stop offset=".46" stop-color="#cfdaf6"/><stop offset=".55" stop-color="#9aaad8"/><stop offset="1" stop-color="#536695"/>
    </linearGradient>
    <linearGradient id="flight-plume">
      <stop stop-color="#7258ff" stop-opacity="0"/><stop offset=".48" stop-color="#a083ff" stop-opacity=".8"/><stop offset=".78" stop-color="#87deff"/><stop offset="1" stop-color="#fff"/>
    </linearGradient>
  </defs>
  <g class="rocket-exhaust">
    <path d="M-17-6C-29-9-39-5-47 0c8 5 18 9 30 6z" fill="url(#flight-plume)"/>
    <path d="M-17-2.6C-26-4-33-2-38 0c5 2 12 4 21 2.6z" fill="#d8f4ff"/>
    <path d="M-35-7h-7m3 14h-5" stroke="#c5acff" stroke-width="1.3" stroke-linecap="round"/>
  </g>
  <path d="M-8-7l-10-12h9L6-8M-8 7l-10 12h9L6 8" fill="#8d68e4" stroke="#e4cdff" stroke-width="1"/>
  <path d="M-11-6h-6l-3 3v6l3 3h6z" fill="#53658e" stroke="#a4afd7" stroke-width="1"/>
  <path d="M-13-8H7c12 0 23 4 29 8-6 4-17 8-29 8h-20z" fill="url(#flight-hull)" stroke="#f2efff" stroke-width="1.15"/>
  <path d="M26-4.8 36 0l-10 4.8 2-4.8z" fill="#aa88f6"/>
  <path d="M-11-4H4m-15 8H6M-8-8V8" fill="none" stroke="#758bbb" stroke-width=".8"/>
  <circle cx="11.5" cy="0" r="5.3" fill="#465476" stroke="#f1eaff" stroke-width="1"/>
  <circle cx="11.5" cy="0" r="3.6" fill="#213d66"/>
  <path d="M9-1.3q1.7-2 4-.9" fill="none" stroke="#a1eaff" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M-3 0h5" stroke="#bdedff" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;
function flightPos(total) {
  let i = 0;
  while (i < STOPS.length - 1 && total >= STOPS[i + 1].at) i++;
  if (i >= STOPS.length - 1) return { i, frac: 0, pos: STOPS.length - 1, prev: STOPS[i], next: null };
  const frac = (total - STOPS[i].at) / (STOPS[i + 1].at - STOPS[i].at);
  return { i, frac, pos: i + frac, prev: STOPS[i], next: STOPS[i + 1] };
}
function orb(s, size) {
  const surface = ['earth', '', '', '', '', '', 'crater', 'crater', 'banded', 'banded', 'banded', 'banded', 'crater'][s.i] || '';
  const classes = ['orb', s.kind, surface, s.name === 'Saturn' ? 'ring' : ''].filter(Boolean).join(' ');
  return h('span', { class: classes, 'aria-hidden': 'true', style: { width: size + 'px', height: size + 'px', '--orb-light': s.c1, '--orb-dark': s.c2, color: s.c1 } },
    h('span', { class: 'orb-surface' }));
}
const usageCache = {}; // key -> { at, total, today, byAgent }
async function loadUsage(ws) {
  const c = usageCache[ws.key];
  if (c && Date.now() - c.at < 60000) return c;
  const r = await D.usage(ws.key, 3650);
  const byAgent = {}; let total = 0;
  for (const [id, t] of Object.entries(r.totals || {})) { byAgent[id] = t.total || 0; total += t.total || 0; }
  const d = new Date(); const dk = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = Object.values((r.byDay || {})[dk] || {}).reduce((a, b) => a + b, 0);
  return (usageCache[ws.key] = { at: Date.now(), total, today, byAgent });
}
function rocketStrip(ws) {
  const title = h('header', { class: 'flight-header' }, h('h2', { text: 'Rocket flight' }),
    h('button', { class: 'btn sm flight-usage', on: { click: () => goPage('usage') } }, 'View usage', h('span', { 'aria-hidden': 'true', text: '↗' })));
  const body = h('div', { class: 'flight-body', 'aria-live': 'polite' }, h('p', { class: 'hint', text: 'Reading token usage…' }));
  const box = h('section', { class: 'space flight-card', 'aria-label': `Rocket flight for ${ws.name}` },
    h('div', { class: 'stars', 'aria-hidden': 'true' }), title, body);
  loadUsage(ws).then((u) => {
    const f = flightPos(u.total);
    const percent = f.next ? Math.min(99.9, Math.floor(f.frac * 1000) / 10) : 100;
    const endpoint = (stop, label) => h('div', { class: 'flight-stop' },
      h('span', { class: 'flight-orbit' }, orb(stop, 32)),
      h('div', null, h('span', { class: 'flight-label', text: label }), h('b', { text: stop.name })));
    put(body,
      h('div', { class: 'flight-total' },
        h('span', { class: 'flight-label', text: 'Total tokens' }),
        h('strong', { class: 'flight-number', title: u.total.toLocaleString(), text: fmtTok(u.total) }),
        h('span', { class: 'flight-today' }, h('b', { text: fmtTok(u.today) }), ' today')),
      h('div', { class: 'flight-route' },
        h('div', { class: 'flight-route-head' },
          h('span', { class: 'flight-label', text: f.next ? 'Next milestone' : 'Flight complete' }),
          f.next ? h('span', { class: 'flight-remaining' }, h('b', { text: fmtTok(f.next.at - u.total) }), ' tokens remaining') : null),
        h('div', { class: 'flight-leg' }, endpoint(f.prev, 'Reached'),
          f.next ? h('div', { class: 'flight-track', role: 'progressbar', 'aria-label': `Progress toward ${f.next.name}`, 'aria-valuenow': percent,
            style: { '--flight-progress': percent + '%' } }, h('span', { class: 'flight-fill' }),
              h('span', { class: 'rocket', html: ROCKET }), h('span', { class: 'flight-percent', 'aria-hidden': 'true', text: percent + '%' })) : null,
          f.next ? endpoint(f.next, 'Next') : null)));
  }).catch((e) => put(body, h('p', { class: 'hint', text: e.message })));
  return box;
}

/* ------------------------------------------------------------------ Home */

function pageHome(ws) {
  const info = S.info || { settings: {} };
  const recent = (info.settings.recent || []).slice(0, 6);
  const clearRecent = async (recentPath) => {
    const result = await safely(() => D.clearRecentProjects(recentPath));
    if (result) { info.settings.recent = result; if (S.page === 'home') drawPage(); }
  };
  const games = h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: 'Your games' }),
    recent.length ? h('button', { class: 'btn sm', text: 'Clear recent', on: { click: async () => {
      if (await confirmBox('Clear recent games?', 'Remove the recent entries from Your games. Your project folders stay on disk.', 'Clear recent')) await clearRecent();
    } } }) : null),
    recent.length ? h('div', { class: 'games' }, recent.map((r, i) => {
      const open = S.tabs.find(w => w.path.toLowerCase() === r.path.toLowerCase());
      return h('div', { class: 'game-list-row' },
      h('button', { class: 'game-row' + (open && open.key === S.active ? ' on' : ''), title: r.path, on: { click: () => { if (open) { activate(open.key); } else openPath(r.path); } } },
        h('span', { class: 'av', 'aria-hidden': 'true', style: { width: '42px', height: '42px', background: COLORS[i % COLORS.length], fontSize: '14px' } }, String(r.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()),
        h('span', { class: 'gr-t' }, h('b', { text: r.name }), h('span', { text: r.path })), h('span', { class: 'chip', text: open ? (open.key === S.active ? 'Open now' : 'Open') : 'Recent' })),
      h('button', { class: 'btn sm game-more', text: '⋯', 'aria-label': `Actions for ${r.name}`, 'aria-haspopup': 'menu', on: { click: e => menu(e.currentTarget, [
        { head: r.name },
        { label: 'Remove from recent', run: () => clearRecent(r.path) },
        { label: 'Delete project folder…', sub: r.path, run: async () => {
          if (open) return deleteProjectFolder(open);
          const result = await safely(() => D.deleteRecentProjectFolder(r.path));
          if (!result) return;
          info.settings.recent = result.recent;
          if (S.page === 'home') drawPage();
          toast(`${r.name} moved to the Recycle Bin.`);
        } },
      ]) } }));
    })) : h('p', { class: 'empty-note', text: 'No recent games. Choose New game to start again.' }));
  const agents = h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: 'Agents' }), ws && ws.team ? h('button', { class: 'btn sm', text: 'Status', on: { click: () => goPage('status') } }) : null),
    ws && ws.team ? h('div', { class: 'arow' }, ws.team.agents.map(a => h('button', { class: 'acard', title: a.role || a.name, on: { click: () => openBig(ws, a.id) } }, avatar(a, ws, 56), h('b', { text: a.name }), statusPill(statusOf(ws, a.id)))))
      : h('p', { class: 'empty-note', text: ws ? 'This game has no team yet. Open the Studio and pick a team.' : 'Open a game to see its agents.' }));
  const n = needsCount();
  const first = ws && ws.inbox.length ? ws.inbox[ws.inbox.length - 1] : null;
  const needs = h('section', { class: 'gcard' }, h('div', { class: 'gc-head' }, h('h2', { text: 'Needs you' }), h('span', { class: 'chip' + (n ? ' warn' : ''), text: n ? `${n} open` : 'Nothing open' })),
    first ? h('div', { class: 'q-first' }, h('b', { text: first.agentName + (first.kind === 'permission' ? ' needs an approval' : ' asks') }), h('p', { text: first.text })) : h('p', { class: 'empty-note', text: 'Agents put questions and approvals here.' }),
    h('button', { class: 'btn' + (n ? ' primary' : ''), text: 'Open Questions', on: { click: () => goPage('questions') } }));
  const ok = (good, text) => h('span', { class: 'chip ' + (good ? 'ok' : 'warn'), text: (good ? '✓ ' : '! ') + text });
  return [
    h('header', { class: 'hero' }, h('img', { src: 'logo.svg', alt: '' }), h('div', null, h('h1', { text: 'Orbie Studio' }), h('p', { class: 'tagline', text: 'Your team\'s AI game studio' })),
      h('div', { class: 'pacts' }, ws ? h('button', { class: 'btn primary big', text: 'Game plan', on: { click: openGamePlan } }) : null,
        ws ? h('button', { class: 'btn big', text: 'Open the Studio', on: { click: () => studioView('canvas') } }) : null,
        ws && ws.team ? h('button', { class: 'btn big', text: 'Mockup approval', on: { click: () => { S.page = 'approval'; paintPage(); } } }) : null,
        h('button', { class: 'btn big' + (ws ? '' : ' primary'), text: 'Open project folder', on: { click: openProjectFlow } }))),
    ws ? rocketStrip(ws) : needGame('Pick the folder of a game. Its agents start side by side, and the rocket flight begins.'),
    h('div', { class: 'cols3' }, games, agents, needs),
    h('footer', { class: 'pc' }, ok(!!info.claudePath, 'Claude Code'), ok(!!info.gitPath, 'Git'), ok(!!info.curlPath, 'Status lights'),
      h('span', { class: 'chip', text: 'Orbie Studio ' + (info.version || '') }), h('button', { class: 'chip link', text: 'Quick guide (PDF)', on: { click: () => safely(() => D.openGuide()) } }), h('span', { class: 'hint', text: 'Agents use your own Claude Code sign-in.' })),
  ];
}

/* ------------------------------------------------------------------ Status */

function pageStatus(ws) {
  if (!ws || !ws.team) return [head('Agent status', 'What each agent does now.'), needGame('The Status screen shows the agents of the open game.')];
  const live = ws.team.agents.filter(a => running(ws, a.id)).length;
  return [
    head('Agent status', `${ws.name} · ${live} of ${ws.team.agents.length} agents run now.`,
      h('button', { class: 'btn big primary', text: 'Launch team', on: { click: () => { goPage('studio'); launchTeam(ws); } } }), h('button', { class: 'btn big', text: 'Edit team', on: { click: () => teamModal(ws) } })),
    h('div', { class: 'agrid' }, ws.team.agents.map(a => {
      const st = statusOf(ws, a.id); const on = running(ws, a.id);
      const model = (MODELS.find(m => m[0] === (a.model || '')) || ['', a.model || 'Default'])[1];
      const mode = (MODES.find(m => m[0] === (a.permissionMode || 'default')) || ['', ''])[1];
      return h('section', { class: 'gcard agent-card' + (st === 'needs' ? ' needs' : '') },
        h('div', { class: 'ac-top' }, avatar(a, ws, 64), h('div', { class: 'ac-t' }, h('h2', { text: a.name }), h('p', { text: a.role || '' })), statusPill(st)),
        h('p', { class: 'ac-note', text: agentNote(ws, a) }),
        h('div', { class: 'ac-meta' }, a.command && a.command !== 'claude' ? h('span', { class: 'chip', text: 'Runs: ' + a.command }) : h('span', { class: 'chip', text: 'Model: ' + model }), mode ? h('span', { class: 'chip' + (a.permissionMode === 'bypassPermissions' ? ' warn' : ''), text: mode }) : null, h('span', { class: 'chip', text: 'Own context and brain' })),
        h('div', { class: 'ac-acts' }, h('button', { class: 'btn', text: 'Open console', on: { click: () => openBig(ws, a.id) } }),
          on ? h('button', { class: 'btn', text: 'Stop', on: { click: () => stopAgent(ws, a.id) } }) : h('button', { class: 'btn primary', text: 'Start', on: { click: () => startAgent(ws, a.id, { resume: true }) } }),
          h('button', { class: 'btn ghost', text: 'Replies', on: { click: () => repliesModal(ws, a.id) } })));
    })),
  ];
}

/* ------------------------------------------------------------------ Previews: the newest work of each agent */

function pagePreviews(ws) {
  if (!ws || !ws.team) return [head('Previews', 'The newest work of each agent.'), needGame('The Previews screen shows the newest answer and the views of each agent.')];
  const latest = {};
  for (const r of ws.replies) latest[r.agentId] = r;
  const views = ((ws.board && ws.board.tiles) || []).filter(t => t.owner && t.type !== 'console');
  return [
    head('Previews', `${ws.name} · the newest answer and the views of each agent.`),
    h('div', { class: 'agrid wide' }, ws.team.agents.map(a => {
      const r = latest[a.id];
      const mine = views.filter(v => v.owner === a.id);
      const md = h('div', { class: 'md pv-md' });
      if (r) renderMd(md, r.text);
      return h('section', { class: 'gcard pv' },
        h('div', { class: 'ac-top' }, avatar(a, ws, 44), h('div', { class: 'ac-t' }, h('h2', { text: a.name }), h('p', { text: r ? 'Answered at ' + hhmm(r.at) : 'No answer yet' })), statusPill(statusOf(ws, a.id))),
        r ? md : h('p', { class: 'empty-note', text: 'When this agent finishes a turn, its answer shows here.' }),
        mine.length ? h('div', { class: 'ac-meta' }, mine.map(v => h('button', { class: 'chip link', text: 'View: ' + (v.title || v.path || v.type), on: { click: () => { studioView('board'); setFocus(ws, v); fitAll(ws, true); } } }))) : null,
        h('div', { class: 'ac-acts' }, r ? h('button', { class: 'btn', text: 'Open all answers', on: { click: () => repliesModal(ws, a.id) } }) : null,
          h('button', { class: 'btn ghost', text: 'Open console', on: { click: () => openBig(ws, a.id) } })));
    })),
  ];
}

/* ------------------------------------------------------------------ Usage: the rocket flight */

function pageUsage(ws) {
  if (!ws) return [head('Usage', 'The rocket flight of a game.'), needGame('The rocket flies one stop for each token goal of the open game.')];
  const lede = h('p', { class: 'lede', text: 'Reading the token logs of this game…' });
  const chips = h('div', { class: 'pacts' });
  const space = h('div', { class: 'space full' }, h('div', { class: 'stars' }));
  const byAgent = h('section', { class: 'gcard' }, h('h2', { text: 'Tokens of each agent' }));
  const plan = h('section', { class: 'gcard' }, h('h2', { text: 'Flight plan' }));
  loadUsage(ws).then((u) => {
    const f = flightPos(u.total);
    lede.textContent = `${ws.name} used ${fmtTok(u.total)} tokens in its whole life. ${fmtTok(u.today)} tokens today.`;
    put(chips, f.next ? h('span', { class: 'chip', text: `Next stop: ${f.next.name} at ${fmtTok(f.next.at)}` }) : null,
      h('span', { class: 'chip' + (u.total >= WARN_AT ? ' warn' : ''), text: u.total >= WARN_AT ? 'Past the warning line (Saturn, 1.0B)' : 'Warning line: Saturn, 1.0B' }),
      h('button', { class: 'btn', text: 'Chart by day', on: { click: () => usageModal(ws) } }));
    const GAP = 170, PAD = 110;
    const track = h('div', { class: 'track', style: { width: (PAD * 2 + GAP * (STOPS.length - 1)) + 'px' } },
      h('span', { class: 'path' , style: { left: PAD + 'px', width: GAP * (STOPS.length - 1) + 'px' } }), h('span', { class: 'path done', style: { left: PAD + 'px', width: (GAP * f.pos).toFixed(0) + 'px' } }),
      STOPS.map(s => h('div', { class: 'stop' + (u.total >= s.at ? ' passed' : '') + (s.at === WARN_AT ? ' warnline' : ''), style: { left: (PAD + GAP * s.i) + 'px' } }, orb(s, s.kind === 'air' ? 22 : s.kind === 'gal' ? 54 : 40), h('b', { text: s.name }), h('span', { text: s.at ? fmtTok(s.at) : 'Start' }))),
      h('span', { class: 'rocket', style: { left: (PAD + GAP * f.pos).toFixed(0) + 'px' }, html: ROCKET }));
    space.append(track);
    requestAnimationFrame(() => { space.scrollLeft = Math.max(0, PAD + GAP * f.pos - space.clientWidth / 2); });
    const agents = (ws.team ? ws.team.agents : []).map(a => ({ a, n: u.byAgent[a.id] || 0 }));
    const other = Object.entries(u.byAgent).filter(([id]) => !agents.some(x => x.a.id === id)).reduce((s, [, n]) => s + n, 0);
    const max = Math.max(1, ...agents.map(x => x.n), other);
    byAgent.append(...[...agents.map(x => h('div', { class: 'urow' }, avatar(x.a, ws, 34), h('b', { text: x.a.name }), h('span', { class: 'ubar' }, h('span', { style: { width: (x.n / max * 100).toFixed(1) + '%', background: x.a.color || 'var(--accent)' } })), h('span', { class: 'un', text: fmtTok(x.n) }))),
      other ? h('div', { class: 'urow' }, h('span', { class: 'av', style: { width: '34px', height: '34px', background: '#5b6475' } }), h('b', { text: 'Other sessions' }), h('span', { class: 'ubar' }, h('span', { style: { width: (other / max * 100).toFixed(1) + '%' } })), h('span', { class: 'un', text: fmtTok(other) })) : null,
      !u.total ? h('p', { class: 'empty-note', text: 'No tokens yet. Start an agent, and the rocket lifts off.' }) : null].filter(Boolean));
    plan.append(h('div', { class: 'plan' }, STOPS.map(s => h('div', { class: 'prow' + (u.total >= s.at ? ' passed' : '') + (f.next === s ? ' next' : '') }, orb(s, 18), h('b', { text: s.name }), h('span', { text: s.at ? fmtTok(s.at) : 'Start' }), h('span', { class: 'pst', text: u.total >= s.at ? 'Passed' : f.next === s ? 'Next' : '' })))));
  }).catch((e) => { lede.textContent = e.message; });
  return [h('header', { class: 'phead' }, h('div', null, h('h1', { text: 'Usage' }), lede), chips), space, h('div', { class: 'cols2' }, byAgent, plan)];
}

/* ------------------------------------------------------------------ Questions */

function pageQuestions(ws) {
  if (!ws) return [head('Questions', 'Questions and approvals from the agents.'), needGame('Agents put questions and approvals on this screen.')];
  const items = ws.inbox.slice().reverse();
  const list = items.length ? items.map(it => {
    const agentId = it.consoleId.split(':').slice(1).join(':');
    const a = agentById(ws, agentId) || { name: it.agentName, color: '#5b6475' };
    const input = h('input', { class: 'input', placeholder: 'Type your own answer', 'aria-label': 'Your answer to ' + it.agentName });
    const answer = async (text) => { if (!String(text).trim()) return; await safely(() => D.answer(ws.key, it.id, text)); };
    const perm = it.kind === 'permission';
    return h('section', { class: 'gcard qcard' },
      h('div', { class: 'ac-top' }, avatar(a, ws, 48), h('div', { class: 'ac-t' }, h('h2', { text: it.agentName + (perm ? ' needs an approval' : ' asks') }), h('p', { text: hhmm(it.at) })), h('span', { class: 'chip warn', text: 'Waits for you' })),
      h('p', { class: 'qtext', text: it.text }),
      perm ? null : (it.options && it.options.length ? h('div', { class: 'qopts' }, it.options.map((o, i) => h('button', { class: 'opt', on: { click: () => answer(o) } }, h('span', { class: 'key', text: 'ABCDEFGH'[i] || '•' }), o))) : null),
      perm ? null : h('form', { class: 'qform', on: { submit: (e) => { e.preventDefault(); answer(input.value); } } }, input, h('button', { class: 'btn primary', text: 'Send' })),
      h('div', { class: 'ac-acts' }, h('button', { class: 'btn' + (perm ? ' primary' : ''), text: 'Open console', on: { click: () => openBig(ws, agentId) } }), h('button', { class: 'btn ghost', text: 'Dismiss', on: { click: () => D.dismiss(ws.key, it.id) } })));
  }) : [h('section', { class: 'gcard empty' }, h('h2', { text: 'Nothing waits for you' }), h('p', { text: 'Agents put questions and approvals here. You can also write to an agent on the right.' }))];
  // write to one agent
  const to = h('select', { class: 'select', 'aria-label': 'Agent' }, (ws.team ? ws.team.agents : []).map(a => h('option', { value: a.id, text: a.name + (running(ws, a.id) ? '' : ' (not running)') })));
  const ta = h('textarea', { class: 'textarea', rows: 5, placeholder: 'Write to this agent. Start with / to run a command.', 'aria-label': 'Message' });
  const send = async () => {
    const text = ta.value.trim(); if (!text || !to.value) return;
    const r = await safely(() => D.say(ws.key, { to: to.value, text }));
    if (r) { ta.value = ''; toast(r.sent && r.sent.length ? `Sent to ${r.sent.join(', ')}` : 'That agent is not running. Start it first.', r.sent && r.sent.length ? '' : 'err'); }
  };
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  const write = h('section', { class: 'gcard write' }, h('h2', { text: 'Write to an agent' }), ws.team ? [to, ta, h('div', { class: 'ac-acts' }, h('button', { class: 'btn primary', text: 'Send', on: { click: send } }), h('span', { class: 'hint', text: 'Enter sends. Shift+Enter adds a line.' }))] : h('p', { class: 'empty-note', text: 'This game has no team yet.' }));
  return [head('Questions', `${ws.name} · ${items.length ? items.length + ' open' : 'nothing open'}.`), h('div', { class: 'qcols' }, h('div', { class: 'qlist' }, list), write)];
}

/* ------------------------------------------------------------------ Team: not built yet */

function pageTeam() {
  const item = (t, s) => h('div', { class: 'tm' }, h('b', { text: t }), h('span', { text: s }));
  return [head('Team', 'Team features are not built yet.'),
    h('section', { class: 'gcard' }, h('span', { class: 'chip warn', text: 'Planned: build step 5' }), h('h2', { text: 'What the Team screen will hold' }),
      h('p', { class: 'ac-note', text: 'The Team screen needs one shared online database. Orbie Studio does not have it yet, so this screen shows the plan only. Nothing on this screen sends or stores data.' }),
      h('div', { class: 'tmgrid' }, item('Members and hours', 'Active hours and background hours of each member.'), item('Join with a code', 'A 5-digit code. The team lead approves each member and sets a role.'),
        item('Questions to the team lead', 'A member sends a question about a game. The team lead answers.'), item('Team games', 'Members open a game as view only and add comments and sticky notes.'),
        item('Shared prompts', 'Groups of prompts with titles. One click copies a prompt.'), item('Money pool', 'Members pay the team lead by Cash App or Venmo with a QR code. The app tracks the budget.')))];
}

paintPage();

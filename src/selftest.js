// Self-test used only when AGENT_DECK_SELFTEST is set (development). Not reachable in normal use.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execSync } = require('child_process');

const ROOT = process.env.AGENT_DECK_SELFTEST;
const out = path.join(ROOT, 'shots');
const results = [];
function log(name, ok, detail) {
  results.push({ name, ok, detail });
  fs.appendFileSync(path.join(ROOT, 'selftest.log'), (ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '') + '\n', 'utf8');
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let settings = null;
const liveReview = process.env.ORBIE_REVIEW_LIVE_TEST === '1';

async function until(check, message, timeout = 15000) {
  const end = Date.now() + timeout;
  do {
    if (await check()) return;
    await sleep(350);
  } while (Date.now() < end);
  throw new Error(message);
}

async function runLiveReview(win, ctx) {
  const js = code => win.webContents.executeJavaScript(code, true);
  const click = label => js(`[...document.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(label)})?.click()`);
  const button = label => js(`[...document.querySelectorAll('button')].some(b => b.textContent === ${JSON.stringify(label)})`);
  const project = path.join(ROOT, 'Dev', 'demo-game');
  const result = path.join(ROOT, 'result.json');
  const step = (name) => {
    log(name, true);
    fs.writeFileSync(result, JSON.stringify(results, null, 2));
  };
  try {
    await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    await until(() => js('S.tabs.length === 1'), 'Orby did not open the test project.');
    await click('Reviews');
    await until(() => button('New review'), 'Reviews did not load.');
    await click('New review');
    await js(`(() => {
      document.querySelector('.modal input').value = 'Quest gate';
      document.querySelector('.modal textarea').value = 'Implement a CommonJS function called canOpenGate in quest-gate.js at the project root. Export it directly with module.exports. Its one numeric argument is the number of sigils held. Return a boolean based on the exact minimum in the approved revision notes. Read the handoff and its approved reference before building. Create only quest-gate.js with the Write tool, then report completion. The test runner verifies the threshold, so do not run shell commands.';
    })()`);
    await click('Create review');
    await until(() => button('Generate image'), 'The review form did not create an item.');
    await click('Generate image');
    await until(() => button('Generate'), 'The generation dialog did not open.');
    await js(`document.querySelector('.modal textarea').value = 'Sketch of a gate requiring 2 sigils.'; void 0`);
    await click('Generate');
    await until(() => button('Edit image'), 'The fixture generation did not save an image.');
    await until(() => js('!!document.querySelector(".review-image img")'), 'The generated image did not preview.');
    step('Renderer creates a review and previews the generated fixture');
    await click('Edit image');
    await until(() => button('Generate edit'), 'The edit dialog did not open.');
    await js(`document.querySelector('.modal textarea').value = 'Final approved rule: the gate opens at a minimum of 7 sigils. Implement that threshold.'; void 0`);
    await click('Generate edit');
    await until(() => js('document.querySelector(".review-compare")?.textContent.includes("Revision 2")'), 'The edited version did not appear in comparison.');
    if (await button('Send to build')) throw new Error('The UI exposed a handoff before approval.');
    await click('Approve revision');
    await click('Approve');
    await until(() => button('Send to build'), 'The approved revision did not unlock handoff.');
    step('Renderer compares revisions and gates handoff on approval');
    const key = await js('S.tabs[0].key');
    await js(`D.start(${JSON.stringify(key)}, 'builder', {})`);
    const terminal = () => ctx.consoles.get(key + ':builder');
    let trusted = false;
    await until(async () => {
      const current = terminal();
      if (current?.exitCode !== null) throw new Error('Claude exited: ' + current?.window.slice(-1800));
      const prompt = (current?.window || '').replace(/\s+/g, '');
      if (!trusted && prompt.includes('Yes,Itrustthisfolder') && prompt.includes('Entertoconfirm')) {
        trusted = true;
        // Only the disposable fixture created by this test is eligible for automatic confirmation.
        if (prompt.includes('❯No,exit')) {
          await js(`D.input(${JSON.stringify(key + ':builder')}, '\\x1b[B')`);
          await sleep(250);
        }
        await js(`D.input(${JSON.stringify(key + ':builder')}, '\\r')`);
      }
      return current?.hooksSeen || (trusted && /Claude Code|Try "/.test(current?.window || ''));
    }, 'Claude did not start: ' + (terminal()?.window || '').slice(-1000), 45000);
    await sleep(1800);
    await click('Send to build');
    await click('Send to build in Claude');
    await until(() => js(`document.querySelector('.review-list')?.textContent.includes('Sent to build')`), 'The renderer did not register the Claude handoff.');
    step('Approved revision enters a real Claude Code PTY');
    const file = path.join(project, 'quest-gate.js');
    await until(() => fs.existsSync(file), 'Claude did not create quest-gate.js.', 120000);
    await until(() => {
      try {
        delete require.cache[file];
        const canOpenGate = require(file);
        return canOpenGate(2) === false && canOpenGate(6) === false && canOpenGate(7) === true && canOpenGate(8) === true;
      } catch (e) { return false; }
    }, 'Claude’s output did not match the approved rule.');
    await until(() => ctx.projects.get(key)?.replies.some(reply => reply.agentId === 'builder'), 'Claude did not report completion.', 90000);
    step('Claude reads the approved revision, implements the 7-sigil gate and reports completion');
  } catch (error) {
    const c = [...ctx.consoles.values()].find(console => console.agentId === 'builder');
    log('live review test', false, error.message + (c ? '\n' + c.window.slice(-2500) : ''));
    fs.writeFileSync(result, JSON.stringify(results, null, 2));
  }
  setTimeout(() => ctx.quit(), 300);
}

function post(port, p, body) {
  return new Promise((resolve) => {
    const data = typeof body === 'string' ? body : JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, (res) => {
      let raw = ''; res.on('data', c => raw += c); res.on('end', () => resolve({ status: res.statusCode, body: raw }));
    });
    req.on('error', (e) => resolve({ status: 0, body: e.message }));
    req.end(data);
  });
}

module.exports = {
  isolate(app) {
    fs.mkdirSync(ROOT);
    fs.mkdirSync(path.join(ROOT, 'userdata'));
    app.setPath('userData', path.join(ROOT, 'userdata'));
  },
  reviewImageFixture({ reference }) {
    if (reference && reference.type !== 'image/png') throw new Error('The edit did not supply the original PNG.');
    const width = 512;
    const height = 512;
    const pixels = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const start = (y * width + x) * 4;
        const gate = x > 154 && x < 358 && y > 102 && y < 462;
        pixels[start] = gate ? 51 : 90;
        pixels[start + 1] = gate ? 110 : 74;
        pixels[start + 2] = gate ? (reference ? 196 : 152) : 61;
        pixels[start + 3] = 255;
      }
    }
    return require('electron').nativeImage.createFromBitmap(pixels, { width, height }).toPNG();
  },
  before(app) {
    if (!liveReview) {
      fs.rmSync(ROOT, { recursive: true, force: true });
      app.setPath('userData', path.join(ROOT, 'userdata'));
    }
    fs.mkdirSync(out, { recursive: true });
  },
  prepare({ settings: s0, saveSettings }) {
    settings = s0;
    const proj = path.join(ROOT, 'Dev', 'demo-game');
    const agents = path.join(ROOT, 'Dev', 'agents');
    fs.mkdirSync(path.join(agents, 'demo-game'), { recursive: true });
    fs.mkdirSync(proj, { recursive: true });
    fs.writeFileSync(path.join(proj, 'README.md'), '# Demo game\n\nA test project.\n');
    try { execSync('git init -q && git add -A && git -c user.email=t@t -c user.name=t commit -qm init', { cwd: proj, shell: '/bin/bash' }); } catch (e) {}
    const team = {
      name: 'Test crew', projectName: 'Demo Game', projectPath: proj, mcpServers: { roblox_studio: { command: 'cmd.exe', args: ['/c', 'x'] } },
      agents: liveReview ? [
        { id: 'builder', name: 'Claude Builder', role: 'Builds approved game code', command: 'claude', mcp: [], permissionMode: 'acceptEdits', lead: true },
      ] : [
        { id: 'supervisor', name: 'Supervisor', role: 'Plans and checks', color: '#8B9CFF', command: 'bash --norc', autostart: true },
        { id: 'studio', name: 'Studio builder', role: 'Roblox Studio + Luau', color: '#5EE6C3', command: 'bash --norc', autostart: true },
        { id: 'blender', name: 'Blender modeler', role: 'Custom models', color: '#F07CC8', command: 'bash --norc', autostart: true },
        { id: 'qa', name: 'Security + QA', role: 'Scans and tests', color: '#FFC46B', command: 'claude', model: 'claude-opus-5-5', mcp: ['roblox_studio'], autostart: false, prompt: 'You are {agent}. Team: {team}.' },
      ],
    };
    fs.writeFileSync(path.join(agents, 'demo-game', 'team.json'), JSON.stringify(team, null, 2));
    settings.updateRepo = ''; // never reach the real GitHub during the self-test
    settings.guideSeen = true; // no welcome window during the self-test
    settings.agentsRoot = agents;
    settings.openTabs = [proj];
    settings.recent = [{ path: proj, name: 'Demo Game', openedAt: Date.now() }];
    saveSettings();
  },
  async after(win, ctx) {
    if (liveReview) return runLiveReview(win, ctx);
    const shot = async (name) => { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(out, name + '.png'), img.toPNG()); };
    const js = (code) => win.webContents.executeJavaScript(code, true);
    win.webContents.on('console-message', (e, lv, msg) => { const level = e.level !== undefined ? e.level : lv; const message = e.message !== undefined ? e.message : msg; if (level === 'error' || level === 'warning' || level >= 2) results.push({ name: 'renderer console', ok: false, detail: String(message) }); });
    try {
      await new Promise(r => win.webContents.once('did-finish-load', r));
      await sleep(2500);
      log('the app starts on Home', (await js(`S.page`)) === 'home' && (await js(`document.getElementById('page').hidden`)) === false && (await js(`document.querySelectorAll('#navbar .ptabs button').length`)) === 8);
      await sleep(1200); await shot('00_home');
      await js(`goPage('studio')`); await sleep(700);
      log('the Studio tab shows one card for each agent', (await js(`document.querySelectorAll('#page .cv .node').length`)) === 4 && (await js(`document.querySelectorAll('#page .cv .node .av img').length`)) === 4 && (await js(`S.tabs[0].el.hidden`)) === true);
      log('the side panel shows the selected agent', (await js(`document.querySelector('#page .inspector h2').textContent`)) === 'Supervisor');
      await shot('00_studio_canvas');
      await js(`document.querySelector('#page .cv .node[data-id="studio"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await sleep(600);
      log('a double-click opens the big view of that agent', (await js(`S.studioView`)) === 'board' && (await js(`S.tabs[0].el.hidden`)) === false && (await js(`!!document.querySelector('.tile.max')`)) === true && (await js(`document.querySelector('.tile.max .t-name').textContent`)) === 'Studio builder');
      await shot('00_big_view');
      await js(`studioView('canvas')`); await sleep(300);
      log('the Canvas button goes back to the cards', (await js(`document.querySelectorAll('#page .cv .node').length`)) === 4 && (await js(`document.querySelectorAll('.tile.max').length`)) === 0);
      await js(`studioView('board')`); await sleep(500);
      log('the big view shows the board', (await js(`S.tabs[0].el.hidden`)) === false && (await js(`document.getElementById('page').hidden`)) === true);
      log('project tab opened', (await js(`document.querySelectorAll('.tab').length`)) === 1);
      log('4 console tiles', (await js(`document.querySelectorAll('.tile .term').length`)) === 4);
      await shot('01_board');
      await js(`[...document.querySelectorAll('.btn')].find(b=>b.textContent.startsWith('Launch team')).click()`);
      await sleep(400);
      await shot('02_launch_modal');
      log('launch offers to open Roblox Studio first', (await js(`document.querySelector('.modal').textContent.includes('Open Roblox Studio first')`)) === true);
      await js(`[...document.querySelectorAll('.modal .btn')].find(b=>b.textContent==='Launch').click()`);
      await sleep(10000);
      const p = [...ctx.projects.values()][0];
      const cons = [...ctx.consoles.values()];
      log('3 shell consoles running', cons.filter(c => c.pty).length === 3, cons.map(c => c.agentId + ':' + c.status).join(','));
      const sup = ctx.consoles.get(p.key + ':supervisor');
      const port = ctx.port();
      for (const c of ctx.consoles.values()) if (c.pty) c.pty.resize(240, 40); // wide terminals so text checks don't hit line wraps
      // typing straight into an agent: real mouse click + key presses
      const rect = await js(`(()=>{const t=[...document.querySelectorAll('.tile')].find(x=>x.textContent.includes('Blender modeler')&&x.querySelector('.term'));const r=t.querySelector('.term').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      await sleep(300);
      const focusInfo = await js(`(document.activeElement && (document.activeElement.className + ' in ' + (document.activeElement.closest('.tile')||{textContent:''}).textContent.slice(0,30)))`);
      for (const ch of '/help') { win.webContents.sendInputEvent({ type: 'keyDown', keyCode: ch }); win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: ch }); }
      await sleep(600);
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); win.webContents.sendInputEvent({ type: 'char', keyCode: '\r' }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
      await sleep(300);
      const bl = ctx.consoles.get(p.key + ':blender');
      log('typing into an agent reaches its terminal', /\/help/.test(bl.buffer), 'focus=' + focusInfo + ' tail=' + JSON.stringify(bl.buffer.slice(-120)));
      // a /command from the Tell the team bar runs as typed (no wrapper)
      await js(`(()=>{const sel=document.querySelector('.c-to');sel.value='blender';sel.dispatchEvent(new Event('change'));const ta=document.querySelector('.c-text');ta.value='/compact';ta.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
      await sleep(1200);
      log('/command from the bar runs as typed', /bash-5\.2# \/compact/.test(bl.buffer) && !/\[From the owner\] \/compact/.test(bl.buffer), JSON.stringify(bl.buffer.slice(-90)));
      await js(`(()=>{const sel=document.querySelector('.c-to');sel.value='lead';sel.dispatchEvent(new Event('change'));})()`);
      // MCP: initialize, list tools, call tools
      let r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
      log('mcp initialize', r.status === 200 && /agent_deck/.test(r.body), r.body.slice(0, 120));
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', method: 'notifications/initialized' });
      log('mcp notification 202', r.status === 202);
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
      log('mcp tools/list has 7 tools', r.status === 200 && JSON.parse(r.body).result.tools.length === 7);
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_agents', arguments: {} } });
      log('list_agents', /Studio builder/.test(r.body), JSON.parse(r.body).result.content[0].text.split('\n')[0]);
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'send_message', arguments: { to: 'studio builder', message: 'echo HELLO_FROM_SUPERVISOR' } } });
      log('send_message', /Sent to Studio builder/.test(r.body), r.body.slice(0, 140));
      await sleep(1200);
      const studio = ctx.consoles.get(p.key + ':studio');
      log('message typed into Studio builder', /HELLO_FROM_SUPERVIS/.test(studio.buffer.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/[\r\n]/g, '')), JSON.stringify(studio.buffer.slice(-300)));
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'send_message', arguments: { to: 'Security + QA', message: 'hi' } } });
      log('send_message to stopped agent is an error', /isError":true/.test(r.body) && /isn't running/.test(r.body));
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'report_status', arguments: { status: 'Assigning P0 steps' } } });
      log('report_status', /mission map/.test(r.body));
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'ask_owner', arguments: { question: 'Start P1 now?', options: ['Yes, go P1', 'Not yet'] } } });
      log('ask_owner', /Sent to the owner/.test(r.body) && p.inbox.length === 1);
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'handoff', arguments: { to: 'blender', summary: 'Built the kit pieces list.' } } });
      log('handoff writes a file', /Hand-off saved/.test(r.body) && fs.readdirSync(path.join(p.agentsDir, 'handoffs')).length === 1);
      // hooks
      const blender = ctx.consoles.get(p.key + ':blender');
      r = await post(port, `/hook/${blender.token}/notify`, { session_id: '11111111-2222-3333-4444-555555555555', notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' });
      await sleep(300);
      log('hook 204 + needs status', r.status === 204 && blender.status === 'needs');
      log('session id saved', p.sessions.blender === '11111111-2222-3333-4444-555555555555');
      r = await post(port, `/hook/${blender.token}/tool`, {});
      log('hook working', blender.status === 'working');
      r = await post(port, `/hook/${blender.token}/notify`, { notification_type: 'permission_prompt', message: 'Claude needs your permission to use Edit' });
      await sleep(600);
      await shot('03_running_inbox');
      log('inbox shows 2 items', (await js(`document.querySelectorAll('.ibx').length`)) === 2);
      // answer the question from the UI
      await js(`[...document.querySelectorAll('.ibx .opts .btn')][0].click()`);
      await sleep(900);
      log('answer typed into Supervisor', /\[Answer from the owner\] Yes, go P1/.test(sup.buffer));
      // claude agent failure path (claude not installed here)
      await js(`(()=>{const t=[...document.querySelectorAll('.tile')].find(x=>x.textContent.includes('Security + QA'));[...t.querySelectorAll('.btn')].find(b=>b.textContent==='Start').click();})()`);
      await sleep(1200);
      const qa = ctx.consoles.get(p.key + ':qa');
      log('qa output', true, qa ? qa.buffer.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\s+/g, ' ').slice(0, 400) : 'none');
      log('claude agent args built', !!qa && fs.readdirSync(path.join(ROOT, 'userdata', 'run')).some(f => f.endsWith('.mcp.json')));
      const mcpFile = fs.readdirSync(path.join(ROOT, 'userdata', 'run')).find(f => f.endsWith('.mcp.json'));
      const mcp = JSON.parse(fs.readFileSync(path.join(ROOT, 'userdata', 'run', mcpFile), 'utf8'));
      log('qa mcp = agent_deck + roblox only', Object.keys(mcp.mcpServers).join(',') === 'agent_deck,roblox_studio', Object.keys(mcp.mcpServers).join(','));
      const gd = path.join(__dirname, 'skills', 'gamedev');
      const gdMissing = require(path.join(gd, '.claude-plugin', 'plugin.json')).skills.filter(s => !fs.existsSync(path.join(gd, s, 'SKILL.md')));
      log('gamedev skills bundled', gdMissing.length === 0, gdMissing.join(', '));
      const qaPlugin = path.join(p.agentsDir, 'skills', 'qa', '.claude-plugin', 'plugin.json');
      const qaSkills = fs.existsSync(qaPlugin) ? require(qaPlugin).skills : [];
      log('qa gets its own picked skills + playbook', qaSkills[0] === './bundled/playbook' && qaSkills.includes('./bundled/router') && qaSkills.every(s => fs.existsSync(path.join(path.dirname(qaPlugin), '..', s, 'SKILL.md'))), qaSkills.join(', '));
      // loops
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent==='Loops').click()`);
      await sleep(300);
      await js(`[...document.querySelectorAll('.modal .btn')].find(b=>b.textContent==='+ New loop').click()`);
      await sleep(300);
      await shot('04_loop_editor');
      await js(`(()=>{const ms=[...document.querySelectorAll('.modal')];const m=ms[ms.length-1];const sels=m.querySelectorAll('select');sels[0].value='studio';sels[1].value='output';sels[1].dispatchEvent(new Event('change'));const inputs=m.querySelectorAll('input.mono');inputs[0].value='PING_LOOP';[...m.querySelectorAll('.btn')].find(b=>b.textContent==='Add loop').click();})()`);
      await sleep(300);
      await js(`[...document.querySelectorAll('.modal .btn')].find(b=>b.textContent==='Save loops').click()`);
      await sleep(500);
      log('loop saved', p.loops.length === 1 && p.loops[0].trigger === 'output', JSON.stringify(p.loops[0] || {}).slice(0, 160));
      studio.pty.write('echo PING_LOOP\r');
      await sleep(3500);
      log('output loop fired', (p.loops[0].runs || 0) >= 1);
      // owner talks to the team
      await js(`(()=>{const ta=document.querySelector('.c-text');ta.value='Make the plaza brighter and check the bridge road';ta.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
      await sleep(1200);
      log('owner message routed to lead', /\[From the owner\] Make the plaza brighter/.test(sup.buffer) && /Route this/.test(sup.buffer));
      await js(`(()=>{const t=[...document.querySelectorAll('.tile')].find(x=>x.textContent.includes('Studio builder'));t.querySelector('[title="Comment to this agent"]').click();})()`);
      await sleep(200);
      await js(`(()=>{const ta=document.querySelector('.c-text');ta.value='Use the warmer lamp color';ta.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
      await sleep(1200);
      log('comment reaches Studio builder', /\[Comment from the owner\] Use the warmer lamp color/.test(studio.buffer));
      // agents show views
      const { nativeImage } = require('electron');
      fs.mkdirSync(path.join(p.path, 'screenshots'), { recursive: true });
      fs.writeFileSync(path.join(p.path, 'screenshots', 'plaza.png'), (await win.webContents.capturePage({ x: 0, y: 0, width: 640, height: 400 })).toPNG());
      void nativeImage;
      const stu = studio;
      r = await post(port, `/mcp/${stu.token}`, { jsonrpc: '2.0', id: 20, method: 'tools/call', params: { name: 'show_view', arguments: { title: 'Spawn plaza, side view', kind: 'image', path: 'screenshots/plaza.png' } } });
      log('show_view image', /owner's board/.test(r.body), r.body.slice(0, 160));
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 21, method: 'tools/call', params: { name: 'show_view', arguments: { title: 'P0 test results', kind: 'text', text: 'PASS keep list\nPASS scan rules\nFAIL game passes export (2 missing)' } } });
      log('show_view text', /owner's board/.test(r.body));
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 22, method: 'tools/call', params: { name: 'show_view', arguments: { title: 'Bad', kind: 'image', path: '/etc/passwd' } } });
      log('show_view refuses files outside the project', /isError":true/.test(r.body));
      await sleep(900);
      log('view tiles on the board', (await js(`document.querySelectorAll('.imgv img').length`)) === 1 && (await js(`document.querySelectorAll('.textv').length`)) === 1);
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent.startsWith('Layout')).click()`);
      await sleep(200);
      await js(`[...document.querySelectorAll('.menu button')].find(b=>b.textContent.startsWith('Fit')).click()`);
      await sleep(900);
      await shot('09_views_and_talk');
      // app shortcuts: project files make Roblox Studio + Unreal show up
      fs.writeFileSync(path.join(p.path, 'default.project.json'), '{}');
      fs.writeFileSync(path.join(p.path, 'Game.uproject'), '{}');
      const L = await js(`window.deck.launchers('${p.key}')`);
      log('shortcuts detected', ['roblox-studio', 'unreal', 'vscode', 'rojo', 'folder'].every(id => L.some(l => l.id === id)), L.map(l => l.id + ':' + (l.run && l.run.type)).join(', '));
      await js(`(()=>{const ws=null;})()`);
      await sleep(9500);
      log('shortcut chips on the toolbar', (await js(`document.querySelectorAll('.lchip').length`)) >= 4);
      // kanban the agents use
      r = await post(port, `/mcp/${sup.token}`, { jsonrpc: '2.0', id: 30, method: 'tools/call', params: { name: 'task_board', arguments: { action: 'add', text: 'Export the UI kit scripts', agent: 'studio builder' } } });
      log('task_board add', /is in To do/.test(r.body), r.body.slice(0, 120));
      r = await post(port, `/mcp/${stu.token}`, { jsonrpc: '2.0', id: 31, method: 'tools/call', params: { name: 'task_board', arguments: { action: 'move', id: 'T1', column: 'doing' } } });
      log('task_board move', /is in Doing/.test(r.body));
      await sleep(600);
      log('kanban card shows on the board', (await js(`[...document.querySelectorAll('.kb-col')].map(c=>c.textContent).join('|')`)).includes('Export the UI kit scripts'));
      // suggested edits on a markdown file
      ctx.projects.get(p.key);
      await js(`(()=>{})()`);
      studio.pty.resize(240, 40); await sleep(300);
      const r2 = await js(`window.deck.suggestEdits('${p.key}', { rel: 'README.md', text: '# Demo game\\n\\nA test project with a brighter plaza.\\n', to: 'studio', note: 'brighter' })`);
      log('suggest edits writes a diff + tells the agent', /suggestions/.test(r2.file) && r2.to === 'Studio builder' && p.feed.some(f => f.kind === 'edit') && /\+ A test project with a brighter plaza/.test(fs.readFileSync(r2.file, 'utf8')));
      // Ask Orbie: the bar offers it, and a team with phases writes PHASES.md
      log('the message bar offers Ask Orbie', (await js(`[...document.querySelectorAll('.c-to option')].some(o => o.value === '#orbie')`)) === true);
      const plain = JSON.parse(JSON.stringify(p.team));
      await js(`window.deck.saveTeam('${p.key}', Object.assign(${JSON.stringify(plain)}, { phases: [{ name: 'Story and art visuals', goal: 'the 12-picture mockup', done: 'owner approves', agents: ['studio'] }, { name: 'First level', goal: 'a playable level', done: 'QA passes', agents: [] }] }))`);
      const phasesMd = fs.existsSync(path.join(p.path, 'PHASES.md')) ? fs.readFileSync(path.join(p.path, 'PHASES.md'), 'utf8') : '';
      log('a team with phases writes PHASES.md', /## Phase 1: Story and art visuals/.test(phasesMd) && /Agents: Studio builder/.test(phasesMd) && /## Phase 2: First level/.test(phasesMd), phasesMd.slice(0, 160));
      await js(`window.deck.saveTeam('${p.key}', ${JSON.stringify(plain)})`);
      // markup: draw on the shared image and send it
      await js(`(()=>{const t=[...document.querySelectorAll('.tile')].find(x=>x.querySelector('.imgv'));t.querySelector('[title^="Mark up"]').click();})()`);
      await sleep(900);
      await js(`(()=>{const c=document.querySelector('.mk-canvas');const r=c.getBoundingClientRect();const ev=(t,x,y)=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,clientX:r.left+x,clientY:r.top+y,pointerId:1}));ev('pointerdown',20,20);ev('pointermove',120,80);ev('pointermove',200,40);ev('pointerup',200,40);})()`);
      await sleep(200);
      await shot('10_markup');
      await js(`(()=>{const m=[...document.querySelectorAll('.modal')].pop();m.querySelector('input.input').value='Make the lamps warmer';[...m.querySelectorAll('.btn')].find(b=>b.textContent==='Send markup').click();})()`);
      await sleep(900);
      const mk = path.join(p.agentsDir, 'markups');
      log('markup saved + sent', fs.existsSync(mk) && fs.readdirSync(mk).some(f => f.endsWith('.png')) && /\[Markup from the owner\]/.test(studio.buffer));
      // usage: a fake Claude Code log for this project
      const os = require('os');
      const fakeDir = path.join(os.homedir(), '.claude', 'projects', 'agentdeck-selftest');
      fs.mkdirSync(fakeDir, { recursive: true });
      const sid = '11111111-2222-3333-4444-555555555555';
      const lines = [];
      for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) lines.push(JSON.stringify({ cwd: p.path, sessionId: k === 2 ? 'zzz' : sid, timestamp: new Date(Date.now() - d * 86400000 - k * 1000).toISOString(), requestId: 'r' + d + k, message: { id: 'm' + d + k, model: 'claude-opus-5-5', usage: { input_tokens: 1200 * (k + 1), output_tokens: 800 + d * 100, cache_read_input_tokens: 40000 + d * 5000, cache_creation_input_tokens: 3000 } } }));
      fs.writeFileSync(path.join(fakeDir, 's.jsonl'), lines.join('\n') + '\n');
      const U = await js(`window.deck.usage('${p.key}', 14)`);
      log('usage counts this project', U.messages === 18 && !!U.totals.blender && !!U.totals.other, JSON.stringify(Object.keys(U.totals)));
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent==='Usage').click()`);
      await sleep(1500);
      await shot('11_usage');
      await js(`document.querySelector('.modal .m-head .icon-btn').click()`);
      fs.rmSync(fakeDir, { recursive: true, force: true });
      // agents view
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent.startsWith('Layout')).click()`);
      await sleep(200);
      await js(`[...document.querySelectorAll('.menu button')].find(b=>b.textContent.startsWith('Agents view')).click()`);
      await sleep(900);
      log('agents view draws 3 connectors', (await js(`document.querySelectorAll('svg.links path.link').length`)) === 3);
      await shot('12_agents_view');
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.title && b.title.startsWith('Show or hide')).click()`);
      await sleep(900);
      await shot('13_agents_view_no_rail');
      log('panel hidden', (await js(`getComputedStyle(document.querySelector('.side')).display`)) === 'none');
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.title && b.title.startsWith('Show or hide')).click()`);
      // updater: a newer version in the update folder is offered; changed libraries need the installer
      // ---------------- updates from GitHub (a local stand-in serves the same paths)
      const srcRoot = path.join(__dirname, '..');
      const crypto = require('crypto');
      const ghFiles = ['src/main.js', 'src/remote/index.html', 'src/renderer/logo.svg'].map(rel => ({ path: rel, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(srcRoot, rel))).digest('hex') }));
      const mineDeps = JSON.parse(fs.readFileSync(path.join(srcRoot, 'package.json'), 'utf8')).dependencies;
      let ghManifest = { product: 'orbie-studio', version: '9.9.8', ref: 'v9.9.8', electron: process.versions.electron, dependencies: mineDeps, notes: '- GitHub notes', files: ghFiles, installer: 'https://github.com/x/y/releases/download/v9.9.8/Orbie-Studio-Setup-9.9.8.exe' };
      let tamper = false;
      const gh = http.createServer((q, s2) => {
        const u = decodeURIComponent(q.url);
        if (u === '/raw/main/update/orbie-studio.json') { s2.writeHead(200, { 'Content-Type': 'application/json' }); return s2.end(JSON.stringify(ghManifest)); }
        const m2 = u.match(/^\/raw\/v9\.9\.8\/(.+)$/);
        if (m2 && fs.existsSync(path.join(srcRoot, m2[1]))) { let b = fs.readFileSync(path.join(srcRoot, m2[1])); if (tamper && /main\.js$/.test(m2[1])) b = Buffer.concat([b, Buffer.from('//x')]); s2.writeHead(200); return s2.end(b); }
        s2.writeHead(404); s2.end();
      });
      await new Promise(r => gh.listen(0, '127.0.0.1', r));
      await js(`window.deck.saveSettings({ updateFeedBase: 'http://127.0.0.1:${gh.address().port}' })`);
      let G = await js(`window.deck.checkUpdate()`);
      log('GitHub update found by itself', G.available && G.via === 'github' && G.version === '9.9.8' && !G.needsInstaller && /GitHub notes/.test(G.notes), JSON.stringify(G).slice(0, 200));
      let staged = null; try { staged = await ctx.updater.stage(ctx.updater.manifest()); } catch (e) { staged = 'ERR ' + e.message; }
      log('GitHub files download and match their checksums', typeof staged === 'string' && !staged.startsWith('ERR') && fs.existsSync(path.join(staged, 'src', 'renderer', 'logo.svg')), String(staged));
      tamper = true;
      let ghBad = ''; try { await ctx.updater.stage(ctx.updater.manifest()); } catch (e) { ghBad = e.message; }
      log('a changed file is refused', /checksum/.test(ghBad), ghBad);
      tamper = false;
      // safety: an update list for another app (for example Agent Deck 1.7.0) is never offered
      const goodManifest = ghManifest;
      ghManifest = Object.assign({}, goodManifest, { product: 'agent-deck' });
      G = await js(`window.deck.checkUpdate()`);
      log('an update for another app is refused', !G.available && /another app/.test(G.githubError || ''), JSON.stringify(G).slice(0, 160));
      ghManifest = Object.assign({}, goodManifest, { ref: '../../other/repo/main' });
      G = await js(`window.deck.checkUpdate()`);
      log('an update with a strange download place is refused', !G.available && /not valid/.test(G.githubError || ''), JSON.stringify(G).slice(0, 160));
      ghManifest = goodManifest;
      ghManifest = Object.assign({}, ghManifest, { dependencies: Object.assign({}, mineDeps, { 'left-pad': '1.0.0' }) });
      G = await js(`window.deck.checkUpdate()`);
      log('GitHub library change offers the installer', G.needsInstaller && /releases\/download/.test(G.installer));
      await js(`window.deck.saveSettings({ updateFeedBase: 'http://127.0.0.1:1' })`);
      G = await js(`window.deck.checkUpdate()`);
      log('no GitHub and no folder shows "not connected"', G.connected === false && !G.available, JSON.stringify(G).slice(0, 160));
      await js(`showUpdate(${JSON.stringify(G)})`); await sleep(200);
      log('title bar says updates are not connected', (await js(`document.getElementById('update-bar').textContent`)).includes('not connected'));
      await shot('20_not_connected');
      await js(`window.deck.saveSettings({ updateFeedBase: '' })`);
      gh.close();
      const upd = path.join(ROOT, 'upd');
      fs.mkdirSync(path.join(upd, 'src', 'renderer'), { recursive: true });
      const mine = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
      fs.writeFileSync(path.join(upd, 'package.json'), JSON.stringify(Object.assign({}, mine, { version: '9.9.9' })));
      fs.writeFileSync(path.join(upd, 'src', 'main.js'), '// new');
      fs.writeFileSync(path.join(upd, 'CHANGES.md'), '# Changes\n\n## 9.9.9\n- Test notes\n');
      await js(`window.deck.saveSettings({ updateSource: ${JSON.stringify(upd)} })`);
      let U2 = await js(`window.deck.checkUpdate()`);
      log('update offered', U2.available && !U2.needsInstaller && U2.version === '9.9.9' && /Test notes/.test(U2.notes), JSON.stringify(U2).slice(0, 200));
      fs.writeFileSync(path.join(upd, 'package.json'), JSON.stringify(Object.assign({}, mine, { version: '9.9.9', dependencies: Object.assign({}, mine.dependencies, { 'left-pad': '1.0.0' }) })));
      U2 = await js(`window.deck.checkUpdate()`);
      log('library change needs the installer', U2.available && U2.needsInstaller);
      // safety: a folder that holds another app is never offered as an update
      fs.writeFileSync(path.join(upd, 'package.json'), JSON.stringify(Object.assign({}, mine, { name: 'agent-deck', version: '9.9.9' })));
      U2 = await js(`window.deck.checkUpdate()`);
      log('a folder with another app is not an update', !U2.available, JSON.stringify(U2).slice(0, 160));
      // safety: the window cannot change where updates come from
      const before = JSON.stringify([settings.updateRepo, settings.remote && settings.remote.enabled]);
      await js(`window.deck.saveSettings({ updateRepo: 'evil/repo', remote: { enabled: true }, agentsRoot: '/' })`);
      log('the window cannot change the update place', JSON.stringify([settings.updateRepo, settings.remote && settings.remote.enabled]) === before && settings.agentsRoot !== '/', JSON.stringify(settings.updateRepo));
      // safety: the window can show a folder, but cannot make the PC run a file
      const badOpen = await js(`window.deck.openPath(${JSON.stringify(path.join(__dirname, 'main.js'))}).then(() => 'opened', e => e.message)`);
      log('the window cannot run a file', /Only folders/.test(badOpen), badOpen);
      // safety: the local server ignores a request that a web page sent through another name
      const rebind = await new Promise((resolve) => { const rq = http.request({ host: '127.0.0.1', port, path: `/mcp/${sup.token}`, method: 'POST', headers: { Host: 'evil.example', 'Content-Type': 'application/json' } }, (rs) => { resolve(rs.statusCode); rs.resume(); }); rq.on('error', () => resolve(0)); rq.end('{}'); });
      log('the local server refuses another host name', rebind === 403, String(rebind));
      // themes
      await js(`setTheme('light')`); await sleep(500);
      log('theme is saved', settings.theme === 'light' && (await js(`document.documentElement.dataset.theme`)) === 'light');
      await shot('21_theme_light');
      await js(`setTheme('aurora')`); await sleep(400); await shot('22_theme_aurora');
      await js(`setTheme('midnight')`); await sleep(400); await shot('23_theme_midnight');
      await js(`setTheme('dark')`); await sleep(400);
      await js(`window.deck.saveSettings({ theme: 'nope' })`);
      log('an unknown theme is ignored', settings.theme === 'dark');
      // pages: every screen draws real data of the open game
      const drawn = {};
      for (const pg of ['home', 'status', 'previews', 'usage', 'questions', 'team']) {
        await js(`goPage('${pg}')`); await sleep(pg === 'usage' || pg === 'home' ? 1600 : 500);
        drawn[pg] = await js(`document.querySelectorAll('#page .gcard').length`);
        await shot('30_page_' + pg);
      }
      log('every page draws', Object.values(drawn).every(n => n > 0), JSON.stringify(drawn));
      await js(`goPage('status')`); await sleep(300);
      log('Status shows one card for each agent with a picture', (await js(`document.querySelectorAll('#page .agent-card .av img').length`)) === 4);
      await js(`goPage('usage')`); await sleep(1600);
      log('Usage shows the 19 stops and the rocket', (await js(`document.querySelectorAll('#page .stop').length`)) === 19 && (await js(`document.querySelectorAll('#page .track .rocket').length`)) === 1);
      await js(`studioView('canvas')`); await sleep(600);
      const cmodes = [];
      for (const m of ['tree', 'orbit', 'lanes', 'timeline', 'flow']) { await js(`document.querySelector('#navbar .lays button[aria-label="${m[0].toUpperCase() + m.slice(1)} layout"]').click()`); await sleep(500); cmodes.push(await js(`S.tabs[0].board.canvas.mode`)); await shot('32_canvas_' + m); }
      log('the five layouts arrange the cards', cmodes.join(',') === 'tree,orbit,lanes,timeline,flow' && (await js(`document.querySelectorAll('#page .cv .edge.give').length`)) === 3, cmodes.join(','));
      await js(`addSticky(S.tabs[0])`); await sleep(300);
      await js(`(()=>{const ta=document.querySelector('#page .sticky textarea');ta.value='Check the lamps';ta.dispatchEvent(new Event('input'));})()`); await sleep(1500);
      log('a sticky note is saved with the game', JSON.parse(fs.readFileSync(path.join(p.agentsDir, 'board.json'), 'utf8')).canvas.notes[0].text === 'Check the lamps');
      await shot('33_canvas_note');
      // connect ball, comment pin and drawing
      await js(`addLink(S.tabs[0], 'studio', 'blender', 'check')`); await sleep(300);
      await js(`(()=>{S.cvTool='comment';drawPage();})()`); await sleep(500);
      const nb = await js(`(()=>{const r=document.querySelector('#page .node[data-id="qa"]').getBoundingClientRect();return {x:Math.round(r.x+40),y:Math.round(r.y+40)}})()`);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: nb.x, y: nb.y, button: 'left', clickCount: 1 }); win.webContents.sendInputEvent({ type: 'mouseUp', x: nb.x, y: nb.y, button: 'left', clickCount: 1 });
      await sleep(400);
      await js(`(()=>{S.cvTool='draw';drawPage();})()`); await sleep(500);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: 220, y: 660, button: 'left', clickCount: 1 });
      for (let i = 1; i <= 8; i++) win.webContents.sendInputEvent({ type: 'mouseMove', x: 220 + i * 22, y: 660 + (i % 2) * 26, button: 'left', modifiers: ['leftButtonDown'] });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: 400, y: 680, button: 'left', clickCount: 1 });
      await sleep(1500);
      const cvs = JSON.parse(fs.readFileSync(path.join(p.agentsDir, 'board.json'), 'utf8')).canvas;
      log('a link, a comment pin and a drawing are saved', cvs.links.length === 1 && cvs.links[0].kind === 'check' && cvs.pins.length === 1 && cvs.pins[0].agentId === 'qa' && cvs.ink.length === 1, JSON.stringify({ links: cvs.links, pins: cvs.pins.length, ink: cvs.ink.length }));
      log('the link shows as a line that can be clicked', (await js(`document.querySelectorAll('#page .edge.user.check').length`)) === 1 && (await js(`document.querySelectorAll('#page .edge.hit').length`)) === 1 && (await js(`document.querySelectorAll('#page .node .ball').length`)) === 4);
      await shot('34_canvas_tools');
      await js(`(()=>{S.cvTool='move';drawPage();})()`); await sleep(300);
      // new game: files, workflow quiz, kickoff, mockup approval
      const storyFile = path.join(ROOT, 'story.txt'); fs.writeFileSync(storyFile, 'Once upon a time');
      const badFile = path.join(ROOT, 'tool.exe'); fs.writeFileSync(badFile, 'MZ');
      const ngr = await js(`window.deck.intakeAdd(S.tabs[0].key, 'story', ${JSON.stringify([storyFile, badFile])})`);
      log('new game: a story file is copied and a program file is refused', ngr.files.story.length === 1 && ngr.skipped.length === 1 && fs.existsSync(path.join(p.path, 'source', 'story', 'story.txt')) && !fs.existsSync(path.join(p.path, 'source', 'story', 'tool.exe')), JSON.stringify(ngr).slice(0, 200));
      const badSlot = await js(`window.deck.intakeAdd(S.tabs[0].key, '../../x', []).then(() => 'ok', e => e.message)`);
      log('new game: an unknown kind of file is refused', /Unknown kind/.test(badSlot), badSlot);
      await js(`goNewGame()`); await sleep(300);
      await js(`(()=>{NG.key=S.tabs[0].key;ngGo(1);})()`); await sleep(700);
      log('new game: the files step shows four boxes', (await js(`document.querySelectorAll('#page .slot').length`)) === 4 && /1 added/.test(await js(`document.querySelector('#page .slot').textContent`)));
      await shot('35_newgame_files');
      await js(`ngGo(2)`); await sleep(300);
      await js(`document.querySelector('#page .quiz .opt').click()`); await sleep(300);
      const q2 = await js(`document.querySelector('#page .quiz').textContent`);
      log('new game: the Steam answer moves the quiz to the engine question', /Question 2 of 19/.test(q2) && /engine/.test(q2), q2.slice(0, 80));
      log('new game: a Roblox game gets Roblox questions and no Steam ones', (await js(`(()=>{const k=NG.answers[0];NG.answers[0]='Roblox';const d=ngDone();NG.answers[0]=k;return d.length===15&&d.some(x=>/Robux/.test(x.q))&&!d.some(x=>/Steam/.test(x.q));})()`)) === true);
      await js(`(()=>{NG.answers[0]='Unity';NG.answers[QUIZ.findIndex(r=>r[0]===ART_Q)]='OpenAI image API (paid)';NG.answers[QUIZ.findIndex(r=>r[0]===BUDGET_Q)]='Up to $100';NG.q=1;drawPage();})()`); await sleep(300);
      log('new game: a Steam game gets no Roblox questions', (await js(`ngDone().length === 19 && ngEngine() === 'unity' && ngDone().slice(1).every(d => !/roblox|robux/i.test(d.q))`)) === true && !/Roblox/.test(await js(`document.querySelector('#page .quiz .qtext').textContent`)));
      await shot('36_newgame_quiz');
      await js(`ngFinish(S.tabs[0], ngDone())`); await sleep(1300);
      const wf = fs.existsSync(path.join(p.path, 'WORKFLOW.md')) ? fs.readFileSync(path.join(p.path, 'WORKFLOW.md'), 'utf8') : '';
      log('new game: the workflow file holds the answer and the fixed rules', /Steam \(PC\), Unity game/.test(wf) && !/Roblox|Robux/.test(wf) && /Publishing always waits/.test(wf), wf.slice(0, 120));
      log('new game: the art service and the budget reach the workflow', /up to \$100/.test(wf) && /SPEND\.md/.test(wf) && /OPENAI_API_KEY/.test(wf), wf.slice(0, 400));
      log('new game opens the guided brief', (await js(`S.page === 'gameplan' && document.querySelector('.plan-section h2')?.textContent === 'Brief' && document.querySelectorAll('.plan-steps button:disabled').length === 3`)) === true);
      await shot('37_game_plan');
      await js(`(()=>{S.page='approval';paintPage();})()`); await sleep(900);
      log('mockup approval shows 12 picture places', (await js(`document.querySelectorAll('#page .shot').length`)) === 12);
      await shot('38_approval');
      await js(`(()=>{delete S.tabs[0].board.canvas.kickoff; S.tabs[0].save();})()`);
      await js(`studioView('board')`); await sleep(500);
      const modes = [];
      for (const m of ['orbit', 'lanes', 'timeline', 'flow', 'tree']) { await js(`document.querySelector('#navbar .lays button[aria-label="${m[0].toUpperCase() + m.slice(1)} layout"]').click()`); await sleep(500); modes.push(await js(`S.tabs[0].board.mode`)); if (m !== 'tree') await shot('31_layout_' + m); }
      log('the five layouts arrange the board', modes.join(',') === 'orbit,lanes,timeline,flow,tree', modes.join(','));
      // team editor
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent==='Team').click()`);
      await sleep(400);
      await js(`[...document.querySelectorAll('.team-list button')].find(b=>b.textContent.includes('Security')).click()`);
      await sleep(300);
      await shot('05_team_editor');
      await js(`document.querySelector('.modal .m-head .icon-btn').click()`);
      // handoff modal
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent==='Hand off').click()`);
      await sleep(300);
      await shot('06_handoff');
      await js(`document.querySelector('.modal .m-head .icon-btn').click()`);
      // add tiles
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent.startsWith('Add')).click()`);
      await sleep(200);
      await js(`[...document.querySelectorAll('.menu button')].find(b=>b.textContent.startsWith('Checklist')).click()`);
      await sleep(400);
      await js(`[...document.querySelectorAll('.toolbar .btn')].find(b=>b.textContent.startsWith('Layout')).click()`);
      await sleep(200);
      await js(`[...document.querySelectorAll('.menu button')].find(b=>b.textContent.startsWith('Fit')).click()`);
      await sleep(900);
      await shot('07_after_layout');
      log('git card shows branch', (await js(`(document.querySelector('.branch')||{}).textContent||''`)).length > 0);
      // ---------------- remote view
      const RP = 7499;
      const rq = (method, pth, body, headers) => new Promise((resolve) => {
        const data = body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
        const req = http.request({ host: '127.0.0.1', port: RP, path: pth, method, headers: Object.assign(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-Agent-Deck': '1', 'Content-Length': Buffer.byteLength(data) }, headers || {}) }, (res) => {
          let raw = ''; res.on('data', c => raw += c); res.on('end', () => resolve({ status: res.statusCode, body: raw, headers: res.headers }));
        });
        req.on('error', (e) => resolve({ status: 0, body: e.message, headers: {} }));
        req.end(data);
      });
      let RI = await js(`window.deck.remoteSet({ enabled: true, port: ${RP} })`);
      log('remote view starts', RI.enabled && RI.listening, JSON.stringify(RI).slice(0, 200));
      log('remote page served', (await rq('GET', '/')).status === 200);
      log('remote state needs pairing', (await rq('GET', '/api/state')).status === 401);
      log('remote write needs the header', (await rq('POST', '/api/pair', { code: RI.code }, { 'X-Agent-Deck': '0' })).status === 403);
      log('remote wrong code refused', (await rq('POST', '/api/pair', { code: RI.code === '000000' ? '111111' : '000000' })).status === 401);
      const firstCode = RI.code;
      const pr = await rq('POST', '/api/pair', { code: RI.code, name: 'Test Mac' });
      const cookie = String((pr.headers['set-cookie'] || [''])[0]).split(';')[0];
      log('remote pairs with the code', pr.status === 200 && /^adr=[a-f0-9]{48}$/.test(cookie), pr.body);
      log('remote code works once', (await rq('POST', '/api/pair', { code: firstCode })).status === 401);
      const ck = { Cookie: cookie };
      const stR = await rq('GET', '/api/state', undefined, ck);
      const st = JSON.parse(stR.body || '{}');
      log('remote state lists the project and consoles', stR.status === 200 && st.projects.length === 1 && st.projects[0].consoles.length >= 3, stR.body.slice(0, 160));
      // live stream: type into the Supervisor from "the Mac" and watch the output come back
      const sse = await new Promise((resolve) => {
        let buf = '';
        const req = http.request({ host: '127.0.0.1', port: RP, path: '/api/events', headers: ck }, (res) => {
          res.on('data', (c) => { buf += c; });
          resolve({ get text() { return buf; }, close: () => req.destroy(), status: res.statusCode });
        });
        req.end();
      });
      await sleep(300);
      const ir = await rq('POST', '/api/input', { id: p.key + ':supervisor', data: 'echo REMOTE_OK_$((40+2))\r' }, ck);
      await sleep(1500);
      log('remote typing reaches the agent and streams back', ir.status === 200 && sse.text.includes('REMOTE_OK_42'), sse.status + ' ' + sse.text.length);
      const sy = await rq('POST', '/api/say', { key: p.key, to: 'lead', text: 'hello from the mac' }, ck);
      await sleep(400);
      log('remote Tell the team works', sy.status === 200 && p.feed.some(f => /hello from the mac/.test(f.text)), sy.body);
      const tk = await rq('POST', '/api/task', { key: p.key, action: 'add', text: 'Remote card', agent: 'Studio builder' }, ck);
      await sleep(300);
      log('remote task add works', tk.status === 200 && sse.text.includes('Remote card'), tk.body);
      const cm = await rq('POST', '/api/command', { id: p.key + ':studio', cmd: 'not a command' }, ck);
      log('remote command must start with /', cm.status === 400);
      const bad = await rq('GET', '/api/markdown?key=' + p.key + '&path=' + encodeURIComponent('../../etc/passwd'), undefined, ck);
      log('remote cannot read outside the project', bad.status === 400);
      sse.close();
      // the page itself, in a separate browser session with the cookie
      const { BrowserWindow, session } = require('electron');
      const ses = session.fromPartition('remote-test');
      await ses.cookies.set({ url: `http://127.0.0.1:${RP}`, name: 'adr', value: cookie.slice(4), httpOnly: true });
      const rw = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: { session: ses } });
      const rErrors = [];
      rw.webContents.on('console-message', (e, lv, msg) => { const level = e.level !== undefined ? e.level : lv; if (level === 'error' || level >= 3) rErrors.push(String(e.message !== undefined ? e.message : msg)); });
      await rw.loadURL(`http://127.0.0.1:${RP}/`);
      await sleep(2500);
      const rjs = (code) => rw.webContents.executeJavaScript(code, true);
      log('remote page shows the agents', (await rjs(`document.querySelectorAll('.chip').length`)) === 4);
      log('remote terminal shows the agent output', (await rjs(`(()=>{const b=R.terms.supervisor.term.buffer.active;let t='';for(let i=0;i<b.length;i++)t+=b.getLine(i).translateToString(true);return t;})()`)).includes('REMOTE_OK_42'));
      const fr = await rq('POST', '/api/resize', { id: p.key + ':studio', cols: 80, rows: 24 }, ck);
      log('remote Fit to this screen resizes the terminal', fr.status === 200 && ctx.consoles.get(p.key + ':studio').cols === 80);
      log('remote page has the task card', (await rjs(`document.getElementById('kanban').textContent.includes('Remote card')`)) === true);
      fs.writeFileSync(path.join(out, '09_remote_desktop.png'), (await rw.webContents.capturePage()).toPNG());
      await rjs(`document.querySelector('.side-tabs [data-tab=tasks]').click()`); await sleep(300);
      fs.writeFileSync(path.join(out, '10_remote_tasks.png'), (await rw.webContents.capturePage()).toPNG());
      rw.setSize(390, 844); await sleep(800);
      fs.writeFileSync(path.join(out, '11_remote_phone_agents.png'), (await rw.webContents.capturePage()).toPNG());
      await rjs(`document.querySelector('.bottom [data-go=talk]').click()`); await sleep(400);
      fs.writeFileSync(path.join(out, '12_remote_phone_talk.png'), (await rw.webContents.capturePage()).toPNG());
      log('remote page has no errors', rErrors.length === 0, rErrors.join(' | ').slice(0, 300));
      rw.destroy();
      // pairing screen for a new device
      const pw = new BrowserWindow({ width: 1000, height: 760, show: false, webPreferences: { partition: 'remote-test-2' } });
      await pw.loadURL(`http://127.0.0.1:${RP}/`); await sleep(1200);
      log('new device sees the pairing screen', (await pw.webContents.executeJavaScript(`!document.getElementById('pair').hidden`, true)) === true);
      fs.writeFileSync(path.join(out, '13_remote_pair.png'), (await pw.webContents.capturePage()).toPNG());
      pw.destroy();
      // the Remote dialog in the app
      await js(`document.querySelector('.remote-btn').click()`); await sleep(500);
      await shot('14_remote_modal');
      RI = await js(`window.deck.remoteInfo()`);
      log('paired device is listed', RI.devices.length === 1 && RI.devices[0].name === 'Test Mac');
      await js(`window.deck.remoteSignOut('all')`);
      log('signed-out device is refused', (await rq('GET', '/api/state', undefined, ck)).status === 401);
      await js(`document.querySelector('.modal .m-head .icon-btn').click()`);
      RI = await js(`window.deck.remoteSet({ enabled: false })`);
      log('remote view turns off', !RI.listening && (await rq('GET', '/')).status === 0);
      // ---------------- replies, main menu, folder switch
      // dialogs stay above agent windows even after many clicks raise them
      await js(`S.z = 50000; for (const el of document.querySelectorAll('.tile')) el.style.zIndex = ++S.z; document.querySelector('.tile').classList.add('max')`);
      await js(`helpModal()`); await sleep(300);
      const topEl = await js(`(()=>{const b=document.querySelector('.modal .m-head .icon-btn').getBoundingClientRect();const e=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return !!(e&&e.closest('.modal'));})()`);
      log('dialog Close button is on top of agent windows', topEl === true);
      await js(`closeAllModals(); document.querySelector('.tile').classList.remove('max')`); await sleep(200);
      const tdir = path.join(require('os').homedir(), '.claude', 'projects', 'agent-deck-selftest');
      fs.mkdirSync(tdir, { recursive: true });
      const tfile = path.join(tdir, 'transcript.jsonl');
      const JL = (o) => JSON.stringify(o);
      fs.writeFileSync(tfile, [
        JL({ type: 'user', message: { role: 'user', content: 'old prompt' } }),
        JL({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'OLD ANSWER' }] } }),
        JL({ type: 'user', message: { role: 'user', content: 'Build the spawn plaza' } }),
        JL({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Starting on the plaza.' }, { type: 'tool_use', id: 't1', name: 'Bash', input: {} }] } }),
        JL({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] } }),
        JL({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '## Done\n\nSpawn plaza is **built**: 412 parts. REPLY_MARKER' }] } }),
      ].join('\n') + '\n');
      const blender2 = ctx.consoles.get(p.key + ':blender');
      r = await post(port, `/hook/${blender2.token}/stop`, { session_id: 'x', transcript_path: tfile });
      await sleep(600);
      const rep = p.replies[p.replies.length - 1];
      log('reply captured at the end of a turn', !!rep && rep.agentId === 'blender' && /Starting on the plaza/.test(rep.text) && /REPLY_MARKER/.test(rep.text) && !/OLD ANSWER/.test(rep.text), rep && rep.text.slice(0, 80));
      log('reply saved to logs/replies.jsonl', fs.existsSync(path.join(p.agentsDir, 'logs', 'replies.jsonl')));
      r = await post(port, `/hook/${blender2.token}/stop`, { session_id: 'x', last_assistant_message: 'Direct message REPLY2' });
      await sleep(400);
      log('reply from last_assistant_message', /REPLY2/.test(p.replies[p.replies.length - 1].text));
      await js(`activate(S.tabs[0].key)`); await sleep(500);
      log('replies panel shows the reply', (await js(`document.querySelector('.replies').textContent.includes('REPLY2')`)) === true);
      log('agent window has a new-reply button', (await js(`!!document.querySelector('.tile .icon-btn.new')`)) === true);
      await shot('15_replies_panel');
      await js(`repliesModal(S.tabs[0], 'blender')`); await sleep(500);
      log('replies dialog shows the full answer', (await js(`document.querySelector('.reply-list').textContent.includes('412 parts')`)) === true);
      await shot('16_replies_modal');
      await js(`closeAllModals()`); await sleep(200);
      log('reply button marked seen', (await js(`!document.querySelector('.tile .icon-btn.new')`)) === true);
      await js(`document.getElementById('main-menu').click()`); await sleep(300);
      const mm = await js(`document.querySelector('.menu').textContent`);
      log('main menu has folders, remote, themes and the quick guide', /Switch this tab to another folder/.test(mm) && /Change agents folder/.test(mm) && /Remote view/.test(mm) && /Midnight/.test(mm) && /Quick guide/.test(mm) && fs.existsSync(path.join(__dirname, 'guide', 'Orbie Studio Quick Guide.pdf')), mm.slice(0, 200));
      await shot('17_main_menu');
      await js(`closeMenu()`);
      await js(`document.querySelector('.toolbar .proj').click()`); await sleep(300);
      log('folder menu opens from the project name', (await js(`document.querySelector('.menu').textContent.includes('Show project folder')`)) === true);
      await shot('18_folder_menu');
      await js(`closeMenu()`);
      const qg = await new Promise((resolve) => { http.get({ host: '127.0.0.1', port: 7499, path: '/icon.png' }, (res) => { resolve(res.statusCode); res.resume(); }).on('error', () => resolve(0)); });
      log('remote view is off, so its port is closed', qg === 0);
      // switch folder: point the tab at a second folder
      const proj2 = path.join(ROOT, 'Dev', 'other-app');
      fs.mkdirSync(proj2, { recursive: true });
      const { dialog } = require('electron');
      const realOpen = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [proj2] });
      const realMsg = dialog.showMessageBox;
      await js(`(async()=>{ const p = switchFolder(S.tabs[0]); await new Promise(r=>setTimeout(r,400)); const b=[...document.querySelectorAll('.modal .btn')].find(x=>/Stop and switch/.test(x.textContent)); if (b) b.click(); await p; })()`);
      await sleep(1500);
      dialog.showOpenDialog = realOpen; void realMsg;
      log('switch folder replaces the tab', (await js(`S.tabs.length === 1 && S.tabs[0].path.endsWith('other-app')`)) === true, await js(`S.tabs.map(t=>t.path).join(',')`));
      const chooser = await js(`(document.querySelector('.modal')||{textContent:''}).textContent`);
      log('new folder gets game team suggestions', /Game studio/.test(chooser) && /Prototype sprint/.test(chooser) && /New game/.test(chooser) && !/Make It In Miami/.test(chooser), chooser.slice(0, 200));
      await shot('19_game_presets');
      await js(`[...document.querySelectorAll('.modal .btn')].find(b=>b.textContent==='Use this team').click()`); await sleep(800);
      const team2 = JSON.parse(fs.readFileSync(path.join(await js(`S.tabs[0].agentsDir`), 'team.json'), 'utf8'));
      log('Game studio team is saved', team2.name === 'Game studio' && team2.agents.length === 5 && team2.agents[0].lead, team2.agents.map(a => a.name).join(', '));
      await js(`closeAllModals()`); await sleep(300);
      try { fs.rmSync(tdir, { recursive: true, force: true }); } catch (e) {}
      // welcome screen
      await js(`document.querySelector('.brand').click()`);
      await sleep(400);
      await shot('08_welcome');
      log('board saved', fs.existsSync(path.join(p.agentsDir, 'board.json')));
    } catch (e) {
      log('selftest crashed', false, e.stack);
    }
    fs.writeFileSync(path.join(ROOT, 'result.json'), JSON.stringify(results, null, 2));
    setTimeout(() => ctx.quit(), 300);
  },
};

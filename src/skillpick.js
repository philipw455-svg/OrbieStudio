// Gives each Claude agent its own skill set: the bundled game-dev skills that fit its role and the game,
// a playbook naming each skill's features, and a skills/ folder where the agent saves what it learns.
// Layout per agent: <agentsDir>/skills/<agentId>/  .claude-plugin/plugin.json, bundled/ (Orbie rewrites it), skills/ (the agent's own, never touched)
'use strict';

const fs = require('fs');
const path = require('path');

const LIB = path.join(__dirname, 'skills', 'gamedev');
const MAX = 14; // keeps each agent's skill list short, so Claude Code never cuts descriptions

/* ---------------------------------------------------------------- catalog of the bundled skills */

let catalog = null;
function load() {
  if (catalog) return catalog;
  catalog = {};
  for (const rel of require(path.join(LIB, '.claude-plugin', 'plugin.json')).skills) {
    const dir = path.join(LIB, rel);
    const md = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
    const front = (md.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
    const desc = (front.match(/description:\s*>?-?\s*([\s\S]*?)(?:\r?\n\w[\w-]*:|$)/) || [])[1] || '';
    const name = path.basename(dir);
    catalog[name] = {
      name, dir, rel: rel.replace(/^\.\//, ''),
      desc: desc.replace(/\s+/g, ' ').trim(),
      features: [...md.matchAll(/^### (.+)$/gm)].map(m => m[1].replace(/^\d+\.\s*/, '').trim()).slice(0, 8),
    };
  }
  return catalog;
}

/* ---------------------------------------------------------------- what this agent needs */

const ENGINE_SKILLS = {
  godot: /^godot-/, unity: /^unity-/, unreal: /^unreal-/, roblox: /^roblox-/, phaser: /^phaser-/, pixi: /^pixijs-/, three: /^threejs-/,
  bevy: /^bevy-/, pygame: /^pygame-/, love: /^love2d-/, defold: /^defold-/, ebiten: /^ebitengine-/,
};

// Engines Orbie's own detect() calls "web" or "none" are narrowed down here from the files.
function engines(projectPath, engine) {
  const read = (f) => { try { return fs.readFileSync(path.join(projectPath, f), 'utf8').slice(0, 200000); } catch (e) { return ''; } };
  if (engine && engine !== 'web' && engine !== 'none') return [engine];
  const out = [];
  const pkg = read('package.json');
  if (/"phaser"\s*:/.test(pkg)) out.push('phaser');
  if (/"pixi\.js"\s*:/.test(pkg)) out.push('pixi');
  if (/"three"\s*:/.test(pkg)) out.push('three');
  if (/bevy\s*=/.test(read('Cargo.toml'))) out.push('bevy');
  if (/hajimehoshi\/ebiten/.test(read('go.mod'))) out.push('ebiten');
  if (fs.existsSync(path.join(projectPath, 'game.project'))) out.push('defold');
  if (/love\./.test(read('main.lua') + read('conf.lua'))) out.push('love');
  if (/pygame/i.test(read('requirements.txt') + read('pyproject.toml') + read('main.py'))) out.push('pygame');
  if (!out.length && engine === 'web') out.push('phaser', 'pixi', 'three');
  return out;
}

// Plan words -> skills. Read from GAME_PLAN.md, WORKFLOW.md and the agent's own role and prompt.
const TOPICS = [
  [/platformer|jump/i, 'platformer'], [/roguelike|roguelite|permadeath/i, 'roguelike'], [/\brpg\b|role-playing|quests?\b/i, 'rpg'],
  [/\bfps\b|shooter|first-person/i, 'fps-shooter'], [/tower defen[cs]e/i, 'tower-defense'], [/puzzle/i, 'puzzle'],
  [/card game|deck-?build/i, 'card-game'], [/survival|crafting/i, 'survival-crafting'], [/visual novel/i, 'visual-novel'],
  [/dialog(ue)?|conversation|npc talk/i, 'dialogue-systems'], [/save|load game|progress(ion)? saved/i, 'save-systems'],
  [/procedural|random(ly)? generat|dungeon gen/i, 'procedural-gen'], [/enemy|enemies|\bai\b|pathfind/i, 'game-ai'],
  [/behaviou?r tree|utility ai/i, 'ai-behavior-trees-utility-ai'], [/shader|vfx|visual effect/i, 'shader-programming'],
  [/audio|sound|music/i, 'audio-design'], [/camera/i, 'camera-systems'], [/controls|controller|gamepad|input/i, 'input-systems'],
  [/physics|ragdoll|vehicle/i, 'physics-tuning'], [/\bjam\b/i, 'game-jam'], [/\bsteam\b/i, 'steam-publish'], [/\bitch(\.io)?\b/i, 'itch-publish'],
  [/simulator|tycoon|economy|currency/i, 'roblox-simulator-economy'], [/multiplayer|co-?op|online/i, 'multiplayer'],
];

const ROLES = [
  { re: /supervisor|lead|producer|manager/i, base: ['game-docs', 'prototype-fast'], engine: null, topics: /jam|publish/ },
  { re: /design/i, base: ['game-docs', 'level-design', 'game-feel', 'game-ui-ux'], engine: null, topics: /^(?!steam|itch|game-jam)/ },
  { re: /artist|art\b|model|blender|asset|animat/i, base: ['create-game-assets', 'shader-programming'], engine: /animation|shader|material|gltf|tilemap|niagara|pixijs|3d-essentials|characters/, topics: /shader|audio/ },
  { re: /\bqa\b|test|review|security|playtest/i, base: ['performance-optimization', 'save-systems'], engine: /test|build|packag|export|datastore|networking|csharp-scripting|gdscript$|luau|core$/, topics: /save|multiplayer|economy/ },
  { re: /./, base: ['game-feel', 'input-systems', 'camera-systems', 'game-ui-ux'], engine: /./, topics: /./ }, // builders and anything else
];

function pick(projectPath, agent, engine) {
  const cat = load();
  const read = (f) => { try { return fs.readFileSync(path.join(projectPath, f), 'utf8').slice(0, 60000); } catch (e) { return ''; } };
  const who = `${agent.name || ''} ${agent.role || ''}`;
  const role = ROLES.find(r => r.re.test(who));
  const text = `${read('GAME_PLAN.md')} ${read('WORKFLOW.md')} ${who} ${agent.prompt || ''}`;
  const eng = engines(projectPath, engine);
  const engineSkills = role.engine ? Object.keys(cat).filter(n => eng.some(e => ENGINE_SKILLS[e].test(n)) && role.engine.test(n)) : [];
  const topics = [];
  for (const [re, name] of TOPICS) {
    if (!re.test(text) || !role.topics.test(name)) continue;
    if (name === 'multiplayer') topics.push(...engineSkills.filter(n => /multiplayer|networking/.test(n)));
    else if (name !== 'roblox-simulator-economy' || eng.includes('roblox')) topics.push(name);
  }
  // Priority when the list is full: router, the engine's core skills (catalog order puts them first), role basics, plan topics, the rest.
  const order = new Set(['router', ...engineSkills.slice(0, 6), ...topics.filter(n => engineSkills.includes(n)), ...role.base, ...topics, ...engineSkills]);
  return [...order].filter(n => cat[n]).slice(0, MAX).map(n => cat[n]);
}

/* ---------------------------------------------------------------- write the agent's plugin */

function playbook(agent, picked, own, home) {
  const cat = load();
  const lines = [
    '---', 'name: playbook',
    `description: ${agent.name}'s skill map for this game. Read it at the start of each new task to pick the right skill and the feature inside it, and before saving something you learned as a new skill.`,
    '---', '', `# ${agent.name}: skill playbook`, '',
    'Orbie Studio picked these skills for your role and this game. Load the one that fits the task (Skill tool), then use the feature that fits.', '',
  ];
  for (const s of picked) {
    lines.push(`## ${s.name}`, s.desc, '');
    if (s.features.length) lines.push('Features: ' + s.features.join(' · '), '');
  }
  if (own.length) {
    lines.push('## Your own skills', 'Skills you saved earlier (in your skills folder):', '');
    for (const o of own) lines.push(`- **${o.name}**: ${o.desc}`);
    lines.push('');
  }
  const rest = Object.values(cat).filter(s => !picked.includes(s));
  lines.push('## Save what you learn',
    `When you work something out that you would want again (a working recipe, an engine quirk, a fix, a test that catches a bug), save it as a skill: ${path.join(home, 'skills', '<short-kebab-name>', 'SKILL.md')}.`,
    'Start the file with `---`, `name: <short-kebab-name>`, `description: <when to use it, one line>`, `---`, then the steps and a code example. Update an existing skill instead of making a near copy. New skills load at your next start; until then read the file.', '',
    '## Other game-dev skills', `Not loaded for you. If a task needs one, read its SKILL.md under ${LIB}:`, '',
    ...rest.map(s => `- ${s.name} (${s.rel})`), '');
  return lines.join('\n');
}

// Returns the plugin folder to pass to --plugin-dir, and the names picked.
function prepare(projectPath, agentsDir, agent, engine) {
  const id = String(agent.id || 'agent').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'agent';
  const home = path.join(agentsDir, 'skills', id);
  const bundled = path.join(home, 'bundled');
  const picked = pick(projectPath, agent, engine);
  fs.rmSync(bundled, { recursive: true, force: true });
  fs.mkdirSync(path.join(home, 'skills'), { recursive: true });
  fs.mkdirSync(path.join(home, '.claude-plugin'), { recursive: true });
  for (const s of picked) fs.cpSync(s.dir, path.join(bundled, s.name), { recursive: true });
  const own = [];
  for (const e of fs.readdirSync(path.join(home, 'skills'), { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    let md = ''; try { md = fs.readFileSync(path.join(home, 'skills', e.name, 'SKILL.md'), 'utf8').slice(0, 4000); } catch (err) { continue; }
    own.push({ name: e.name, desc: ((md.match(/description:\s*(.+)/) || [])[1] || '').trim() });
  }
  fs.mkdirSync(path.join(bundled, 'playbook'), { recursive: true });
  fs.writeFileSync(path.join(bundled, 'playbook', 'SKILL.md'), playbook(agent, picked, own, home));
  fs.writeFileSync(path.join(home, '.claude-plugin', 'plugin.json'), JSON.stringify({
    name: 'orbie-' + id, description: `${agent.name}'s skills in Orbie Studio.`,
    skills: ['./bundled/playbook', ...picked.map(s => './bundled/' + s.name)],
  }, null, 2) + '\n');
  return { dir: home, names: picked.map(s => s.name), own: own.map(o => o.name) };
}

module.exports = { prepare, pick, load };

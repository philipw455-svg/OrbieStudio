'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { createGamePlan } = require('../src/game-plan');

test('approvals carry the latest resolved design into the next section and gate build', async t => {
  const agentsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbie-plan-'));
  t.after(() => fs.rmSync(agentsDir, { recursive: true, force: true }));
  const project = { key: 'lighthouse', agentsDir };
  const prompts = [];
  const reviewerCalls = [];
  const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value));
  const plan = createGamePlan(write, async (_project, prompt, reviewer) => {
    prompts.push(prompt);
    reviewerCalls.push(reviewer);
    return {
      wording: prompts.length % 2 ? 'A lighthouse story' : 'A keeper restores three street lamps.',
      look: 'Wash textures with a cool blue palette',
      questions: prompts.length % 2 ? ['Where is the first puzzle?'] : [],
      imagePrompts: ['Watercolor portrait', 'Flooded street', 'Mirrors crossing the street'],
    };
  });
  await assert.rejects(plan.handoff(project, () => assert.fail('Sent unapproved plan')), /all four/);
  for (let stage = 0; stage < 4; stage++) {
    const first = await plan.review(project, { stage, notes: 'Review this section' });
    const request = { stage, revision: first.proposal.id };
    await assert.rejects(plan.approve(project, request), /Resolve/);
    if (stage === 1) {
      const choice = { provider: 'openai', model: 'gpt-6.2-astra', effort: 'high' };
      await assert.rejects(plan.setReviewer(project, { ...choice, effort: 'unsupported' }), /supported review/);
      const updated = await plan.setReviewer(project, choice);
      assert.deepEqual(updated.approved, first.approved);
      assert.deepEqual(updated.proposal, first.proposal);
      assert.deepEqual(plan.load(project).reviewer, choice);
    }
    const next = await plan.review(project, { ...request, notes: 'The flooded street.' });
    await assert.rejects(plan.approve(project, request), /section changed/);
    const approvedRequest = { stage, revision: next.proposal.id };
    if (stage === 2) {
      await assert.rejects(plan.approve(project, approvedRequest), /three art samples/);
      for (let index = 0; index < 3; index++) await plan.art(project, { ...approvedRequest, index },
        async text => ({ ext: '.png', bytes: Buffer.from(text) }));
    }
    await plan.approve(project, approvedRequest);
  }
  assert.match(prompts[2], /A keeper restores three street lamps/);
  assert.equal(reviewerCalls[2].provider, 'claude');
  assert.deepEqual(reviewerCalls[3], { provider: 'openai', model: 'gpt-6.2-astra', effort: 'high' });
  assert.match(prompts[3], /A keeper restores three street lamps/);
  assert.equal(plan.load(project).approved.length, 4);
  await plan.requestMockup(project, file => assert.match(fs.readFileSync(file, 'utf8'), /Visual treatment/));
  await plan.handoff(project, file => {
    const handoff = fs.readFileSync(file, 'utf8');
    assert.match(handoff, /Main character: .+\.png/);
    assert.match(handoff, /## Playable slice/);
  });
  await plan.handoff(project, () => assert.fail('Sent the same build handoff twice'));
  assert.equal(plan.load(project).released, true);
});

test('self-clean recycles only unreferenced Orbie art, including superseded samples', async t => {
  const agentsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbie-clean-'));
  t.after(() => fs.rmSync(agentsDir, { recursive: true, force: true }));
  const project = { key: 'clean', agentsDir };
  const folder = fs.mkdirSync(path.join(agentsDir, 'game-plan-art'), { recursive: true });
  const pending = path.join(folder, randomUUID() + '.png');
  const approved = path.join(folder, randomUUID() + '.jpg');
  const unused = path.join(folder, randomUUID() + '.png');
  const unrelated = path.join(folder, 'reference.png');
  for (const image of [pending, approved, unused, unrelated]) fs.writeFileSync(image, '');
  fs.writeFileSync(path.join(agentsDir, 'game-plan.json'), JSON.stringify({
    images: [pending], approved: [{ images: [approved] }],
  }));
  const plan = createGamePlan(() => {}, () => {});
  const removed = [];
  const result = await plan.cleanUnusedArt(project, async filename => removed.push(filename));
  assert.deepEqual(removed.map(file => path.toNamespacedPath(file)), [path.toNamespacedPath(unused)]);
  assert.deepEqual(result, { removed: 1, failed: 0 });
});

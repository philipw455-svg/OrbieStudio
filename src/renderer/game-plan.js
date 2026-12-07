'use strict';

function openGamePlan() {
  S.page = 'gameplan';
  paintPage();
}

function pageGamePlan(ws) {
  if (!ws) return [head('Game plan'), needGame('Open a project to build its game plan.')];
  const body = h('div', { class: 'game-plan', text: 'Loading game plan…' });
  const button = (text, click, primary = false) => h('button', { class: 'btn' + (primary ? ' primary' : ''), text, on: { click } });
  D.gamePlan(ws.key).then(({ state: initial, sections, shots, reviewers }) => {
    let state = initial;
    let selected = Math.min(state.approved.length, sections.length - 1);
    let busy = false;
    let notice = '';
    let failed = false;
    let reviewStartedAt = null;
    ws.planNotes ??= {};
    const starters = [
      'Add anything about the player, the premise, or what to preserve from your source.',
      'Describe what the player does repeatedly and the choices you want them to make.',
      'Describe the palette, camera, mood, and references that fit the game.',
      'Describe the shortest sequence that would prove the game is fun.',
    ];

    async function run(status, operation, next = () => {}, isReview = false) {
      if (busy) return;
      busy = true;
      failed = false;
      notice = status;
      reviewStartedAt = isReview ? performance.now() : null;
      render();
      const updateElapsed = () => {
        const elapsed = body.querySelector('.plan-review-elapsed');
        if (!elapsed) return;
        const seconds = Math.floor((performance.now() - reviewStartedAt) / 1000);
        elapsed.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' elapsed';
      };
      let timer;
      if (isReview) {
        updateElapsed();
        timer = setInterval(() => {
          if (body.isConnected) updateElapsed();
          else clearInterval(timer);
        }, 1000);
      }
      try {
        state = await operation();
        next();
        notice = isReview ? 'AI review complete.' : '';
      } catch (error) {
        notice = error.message;
        failed = true;
      } finally {
        clearInterval(timer);
        reviewStartedAt = null;
        busy = false;
        if (body.isConnected) render();
      }
    }

    function reviewerControls() {
      const choice = state.reviewer;
      const options = reviewers[choice.provider];
      const provider = select(Object.entries(reviewers).map(([id, option]) => [id, option.name]), choice.provider);
      const model = select(options.models, choice.model);
      const effort = select(options.efforts, choice.effort);
      const save = next => run('Saving reviewer settings…', () => D.setGamePlanReviewer(ws.key, next));
      provider.addEventListener('change', () => {
        const next = reviewers[provider.value];
        save({ provider: provider.value, model: next.models[0][0],
          effort: next.efforts.some(([id]) => id === choice.effort) ? choice.effort : 'medium' });
      });
      model.addEventListener('change', () => save({ ...choice, model: model.value }));
      effort.addEventListener('change', () => save({ ...choice, effort: effort.value }));
      const field = (label, input) => h('label', { class: 'field' }, h('span', { text: label }), input);
      return h('div', { class: 'plan-reviewer', role: 'group', 'aria-label': 'AI reviewer' },
        field('Provider', provider), field('Model', model), field('Thinking effort', effort));
    }

    function artSamples(panel, entry, editable, request) {
      const files = editable ? state.images : entry.images;
      const keysUrl = 'https://platform.openai.com/api-keys';
      panel.append(h('div', { class: 'plan-samples-heading' },
        h('h3', { text: 'Art samples' }),
        h('div', { class: 'pacts' },
          editable ? button('Image provider and API key', async () => {
            const connection = await safely(() => D.reviewImageStatus(ws.key));
            if (!connection) return;
            const provider = select([['openai', 'OpenAI'], ['gemini', 'Gemini']], connection.provider);
            const input = h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false' });
            modal({
              title: 'Project image provider',
              body: h('div', null,
                h('label', { class: 'field' }, h('span', { text: 'Provider' }), provider),
                h('label', { class: 'field' }, h('span', { text: 'API key (optional when switching to a saved key)' }), input),
                h('p', { class: 'hint', text: 'Keys are saved separately for each provider on this computer for 30 days.' }),
                h('a', { href: 'https://aistudio.google.com/api-keys', target: '_blank', rel: 'noopener noreferrer', text: 'Gemini API Keys' })),
              actions: [{ label: 'Cancel' }, { label: 'Save settings', primary: true, onClick: async () => {
                await D.setReviewImageKey(ws.key, provider.value, input.value);
                input.value = '';
                toast('Project image settings saved.');
              } }],
            });
          }) : null,
          h('a', { href: keysUrl, target: '_blank', rel: 'noopener noreferrer', text: 'OpenAI API Keys' }))));
      panel.append(h('div', { class: 'plan-samples' }, shots.slice(0, editable ? shots.length : files.length).map((name, index) => {
        const image = h('div', { class: 'plan-sample-image', text: files[index] ? 'Loading image…' : 'Add a sample' });
        if (files[index]) D.readImage(ws.key, files[index]).then(src => {
          const preview = h('img', { src, alt: name });
          put(image, h('button', { class: 'plan-image-button', title: `View ${name} at full size`, on: { click: () =>
            modal({ title: name, wide: true, body: h('img', { class: 'plan-image-large', src, alt: name }), actions: [{ label: 'Close' }] }) } }, preview));
        }).catch(() => put(image, 'Image could not be loaded.'));
        const actions = editable ? h('div', { class: 'pacts' },
          button('Add image', () => run('Adding image…', () => D.addGamePlanArt(ws.key, { ...request, index }))),
          button('Generate image', async () => {
            const connection = await safely(() => D.reviewImageStatus(ws.key));
            if (!connection) return;
            const providerName = connection.provider === 'gemini' ? 'Gemini' : 'OpenAI';
            if (await confirmBox(`Generate ${name.toLowerCase()}?`, 'This sends the image prompt to ' + providerName + ' and uses its API billing.', 'Generate image')) {
              run('Generating artwork…', () => D.addGamePlanArt(ws.key, { ...request, index, generate: true }));
            }
          })) : null;
        return h('article', { class: 'plan-sample' }, h('h4', { text: name }), image,
          editable && state.staleImages?.[index] ? h('p', { class: 'hint', text: 'Prompt revised. Review this image or replace it.' }) : null,
          h('details', null, h('summary', { text: 'Image prompt' }), h('p', { text: entry.imagePrompts[index] })), actions);
      })));
    }

    function render() {
      const current = state.approved.length;
      const approved = selected < current;
      const entry = approved ? state.approved[selected] : state.proposal;
      const request = { stage: selected, revision: entry?.id || null };
      const complete = current === sections.length;
      const panel = h('section', { class: 'gcard plan-section', 'aria-labelledby': 'plan-section-title' },
        h('div', { class: 'gc-head' }, h('h2', { id: 'plan-section-title', tabindex: -1, text: sections[selected] }),
          h('span', { class: 'chip' + (approved ? ' ok' : ''), text: approved ? 'Approved' : entry?.questions.length ? 'Needs your input' : entry ? 'Ready for review' : 'Draft' })));
      if (!approved) panel.append(reviewerControls());
      if (entry) {
        const wording = h('div', { class: 'md' });
        const look = h('div', { class: 'md' });
        renderMd(wording, entry.wording);
        renderMd(look, entry.look);
        panel.append(h('div', { class: 'cols2 plan-proposal' },
          h('div', null, h('h3', { text: approved ? 'Approved wording' : 'Proposed wording' }), wording),
          h('div', null, h('h3', { text: 'Visual treatment' }), look)));
      }
      if (entry?.questions.length) {
        panel.append(h('section', { class: 'plan-questions' }, h('h3', { text: 'Questions from the AI' }),
          h('ol', null, entry.questions.map(question => h('li', { text: question })))));
      }
      if (selected === 2 && entry && !entry.questions.length) {
        artSamples(panel, entry, !approved, request);
        if (!approved) panel.append(h('p', { class: 'hint', text: 'Add your own images or generate samples with the selected image provider. To change the look, describe what to adjust and ask for a revision.' }));
        if (approved) panel.append(h('div', { class: 'pacts plan-actions' },
          state.mockupRequested ? h('span', { class: 'chip ok', text: 'Full mockup requested' }) :
            button('Request full mockup', () => run('Sending the art direction…', () => D.requestGamePlanMockup(ws.key))),
          button('Open mockup review', () => { S.page = 'approval'; paintPage(); })));
      }
      if (!approved) {
        const notes = h('textarea', { class: 'textarea', rows: 5, maxlength: '12000', disabled: busy,
          placeholder: entry ? 'Answer the open questions or describe the changes you want.' : starters[selected] });
        notes.value = ws.planNotes[selected] || '';
        const review = () => run(`${state.reviewer.provider === 'openai' ? 'Codex' : 'Claude Code'} is reviewing this section…`,
          () => D.reviewGameSection(ws.key, { ...request, notes: ws.planNotes[selected] || '' }),
          () => { delete ws.planNotes[selected]; }, true);
        const ready = entry && !entry.questions.length && (selected !== 2 || shots.every((_, index) => state.images[index]));
        const approve = () => run('Saving approved section…', () => D.approveGameSection(ws.key, request), () => {
          delete ws.planNotes[selected];
          selected = Math.min(state.approved.length, sections.length - 1);
          requestAnimationFrame(() => {
            if (!body.isConnected) return;
            pageEl.scrollTop = 0;
            body.querySelector('#plan-section-title').focus();
          });
        });
        const approveButton = ready ? button(selected === sections.length - 1 ? 'Approve playable slice' : 'Approve and continue', approve, true) : null;
        const syncApprove = () => {
          if (approveButton) {
            approveButton.disabled = busy || Boolean(notes.value.trim());
            approveButton.title = notes.value.trim() ? 'Ask the AI to apply your changes before approving.' : '';
          }
        };
        notes.addEventListener('input', () => { ws.planNotes[selected] = notes.value; syncApprove(); });
        syncApprove();
        panel.append(h('label', { class: 'field plan-notes' }, h('span', { text: entry?.questions.length ? 'Your answers and changes' : entry ? 'Changes to the wording or look' : 'What should this section capture?' }), notes),
          h('div', { class: 'pacts plan-actions' },
            button(entry ? 'Ask AI to revise' : 'Complete section and ask AI', review, !ready),
            approveButton));
      }
      if (complete && selected === sections.length - 1) {
        const builders = (ws.team?.agents || []).filter(agent => (agent.command || 'claude').trim() === 'claude');
        const buildAgent = select(builders.map(agent => [agent.id, agent.name]),
          builders.find(agent => /build|engineer|program/i.test(agent.role))?.id || builders[0]?.id);
        panel.append(state.released ? h('p', { class: 'chip ok', text: 'Approved slice sent to build' }) :
          h('div', { class: 'pacts plan-actions' },
            builders.length ? h('label', { class: 'field' }, h('span', { text: 'Build agent' }), buildAgent) : h('p', { class: 'hint', text: 'Add a Claude Code build agent in Studio to send this plan.' }),
            builders.length ? button('Send approved slice to build', () => {
              const to = buildAgent.value;
              run('Sending approved plan…', () => D.sendGamePlanToBuild(ws.key, to));
            }, true) : null));
      }
      panel.append(h('p', { class: failed ? 'plan-error' : 'hint', role: failed ? 'alert' : 'status', text: notice }));
      if (reviewStartedAt !== null) {
        panel.append(h('div', { class: 'plan-review-progress' },
          h('progress', { 'aria-label': 'AI review in progress' }),
          h('span', { class: 'hint plan-review-elapsed' })));
      }
      if (failed) panel.append(button('Refresh game plan', openGamePlan));
      if (busy) for (const control of panel.querySelectorAll('button, select')) control.disabled = true;
      const steps = h('nav', { class: 'gcard plan-steps', 'aria-label': 'Game plan sections' }, sections.map((label, index) => {
        const step = button(label, () => { selected = index; notice = ''; failed = false; render(); }, index === selected);
        step.disabled = busy || index > current;
        if (index === selected) step.setAttribute('aria-current', 'step');
        return h('div', null, step, h('span', { class: 'hint', text: index < current ? 'Approved' : index === current ? 'In progress' : 'Upcoming' }));
      }));
      put(body, steps, panel);
    }
    render();
  }).catch(error => put(body, h('p', { role: 'alert', text: error.message })));
  return [head('Game plan', ws.name, button('Open Studio', () => studioView('canvas'))), body];
}

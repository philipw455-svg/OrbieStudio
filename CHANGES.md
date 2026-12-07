# Orbie Studio changes

## 1.0.2
- Reviews gives each piece of game work its own brief, agent, feedback, revisions, and approval.
- Generate concept images or edit a selected image inside Reviews with an OpenAI API key. Edits keep the other files in the revision and retain the earlier design for comparison.
- Send an approved revision and its files to a running Claude Code agent for implementation.

## 1.0.0
- First version of Orbie Studio, your team's AI game studio. Orbie Studio grew out of Agent Deck.
- New look: glass panels on a soft color backdrop, with four themes. Open the main menu and pick Dusk, Daylight, Aurora or Midnight.
- A soft light follows the mouse behind the panels.
- New tab bar: Home, Studio, Previews, Status, Usage, Team and Questions. The app starts on Home.
- Home shows your games, the agents, the open questions and the rocket flight of the open game.
- Studio is a canvas with one card for each agent. Lines show who gives work and who checks it. You can drag a card, and it snaps to the grid.
- Click a card to see the agent in the side panel, with its newest answers and a message box. Double-click a card to open the big view with its live terminal.
- Five icons on the top right arrange the cards: Tree, Orbit, Lanes, Timeline and Flow. Sticky notes stay on the canvas.
- Connect ball: drag the ball on a card to another card to link two agents. Click the line to pick "Gives work" or "Checks the work". Each agent gets the link as a rule at its next start.
- Comment pins: pin a comment on the canvas or on a card. A pin on a card can send its text to that agent.
- Drawing: draw on the canvas. "Clear drawing" removes every drawing.
- New game: four steps. Pick the folder, drop your story, art board, map and character files, answer the workflow quiz, then start. Orbie Studio writes WORKFLOW.md and prepares a kickoff message for the lead agent.
- Mockup approval: 12 places for pictures next to GAME_DIRECTION.md, with Approve and Ask for changes. Orbie Studio does not make the pictures itself.
- Ask Orbie: in the message box, pick "Ask Orbie" and say in words how the team must change, for example "work in phases, phase 1 is story and art, one agent makes the mockup pictures". Orbie shows the new team and its phases, and Use this team saves them. The phases go in PHASES.md, and the change applies at once: agents that left the team stop, new agents start, an agent with a new model restarts and resumes its conversation, and every other running agent gets its new instructions and phase typed in. An agent can now also run Codex instead of Claude Code.
- Full-game plan: 14 phases from the story to the release (story and art, project setup and tests, online services, visual quality bar, sound plan, first assets, analytics, first playable build, onboarding, playtests, mobile and speed, final polish, release pipeline, finish). Pick it in the New game quiz, or ask Orbie for it and change it in words. The order follows the public workflow of Glitch AI Prompts for Game Development. Ask Orbie can also remove the phases again.
- Previews shows the newest answer and the views of each agent.
- Status shows one card for each agent, with Start, Stop and Open console.
- Usage shows the rocket flight: 19 stops from Earth to the Andromeda Galaxy, for the tokens of the whole life of a game. The warning line is Saturn (1 billion tokens).
- Questions shows each question and each approval, and you can write to one agent.
- Team shows the plan only. The Team features need a shared online database, which is not built yet.
- Each agent has a picture. The logo wears a space helmet.
- Quick guide: a new PDF explains the setup of the PC, the install and the first game, with links to every download. The first start offers it, and the main menu opens it. The installer also puts it in the install folder.
- Orbie Studio installs next to Agent Deck and keeps its own settings. The first start copies your recent projects and your agents folder from Agent Deck.
- Game-dev skills: Orbie Studio comes with 79 game-dev skills and a router (from awesome-gamedev-agent-skills, Apache-2.0), for Godot, Unity, Unreal, Roblox, Phaser, three.js and more, plus game feel, level design, save systems, UI, genres, game jams and Steam or itch.io publishing.
- Each agent gets only the skills it needs: Orbie Studio picks them from the agent's role, the game's engine and the words in GAME_PLAN.md (at most 14). A playbook skill lists each one with its features, so the agent loads the right skill and uses the right part of it.
- Agents keep what they learn: when an agent works out a recipe, an engine quirk or a fix, it saves it as its own skill, and it has that skill every time it starts. The activity feed shows which skills each agent started with.
- Safer updates: Orbie Studio reads its own update list (update/orbie-studio.json) and refuses a list or a folder that belongs to another app.
- Safer updates: Orbie Studio no longer searches other drives and cloud folders for an update folder. It uses GitHub, or a folder that you pick.
- Safer window: the window can change the theme only. It cannot change where updates come from, and it cannot make the PC run a file.
- Safer web tiles: an embedded page gets no camera, no microphone and no other permission, and its links open in your browser.
- Safer local server: the server that agents use to talk ignores requests that come through another host name.
- The text cleaner library (DOMPurify) is updated to 3.4.17, which fixes known faults.
- Paired Remote view devices are not copied from Agent Deck. Pair each device again.

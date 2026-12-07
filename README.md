# Orbie Studio

Your team's AI game studio. A Windows command post for running Claude Code agents side by side on one board: real terminals, a team that talks to each other, Replies, Needs you, a task board, Remote view for your Mac or phone, and one-click updates.

Created and published by **Cohesive**. © 2026 Cohesive. All rights reserved. The code is public so every copy can update itself; it is not open source.

## Install

Read the [quick guide (PDF)](src/docs/Orbie%20Studio%20Quick%20Guide.pdf): it explains the setup of the PC, with links to every download.

Download **Orbie-Studio-Setup-x.y.z.exe** from the newest [release](https://github.com/ki11phil0405-bit/agent-deck/releases/latest) and run it. If Windows says "Windows protected your PC", click **More info**, then **Run anyway** (the app is not code-signed yet).

You also need Claude Code: in PowerShell run `irm https://claude.ai/install.ps1 | iex`.

## Visual reviews

Open your game, go to **Reviews**, and create a review for the work you want to see. Assign it to a member of your Studio team. Use **Generate image** for a new concept or **Edit image** on a revision to make a focused change. You can also attach files from outside Orby.

For image generation, enter an OpenAI API key in the image dialog or launch Orby with `OPENAI_API_KEY` in its environment. A key entered in the dialog lasts for that app session. OpenAI bills requests to the API account.

Compare revisions, pin feedback directly on images, and approve the latest revision when it is ready. Start the Claude Code agent in Studio, then use **Send to build** to give that agent the approved files and brief.

## Updates

Every copy checks `update/orbie-studio.json` on this repo's `main` branch every 10 minutes. When a newer version is listed, Orbie Studio shows **Restart to update**, downloads each file from the commit that version lists, checks its SHA-256, backs up the current version and restarts. Updates that change the app's libraries download the new installer from the release instead.

## Publishing a new version (Cohesive)

1. Change the code, add a `## x.y.z` section at the top of `CHANGES.md`, and set `version` in `package.json`.
2. `npm ci` then `npm run dist` (builds `dist/Orbie-Studio-Setup-x.y.z.exe`).
3. Commit the code, then `npm run release` (writes `update/orbie-studio.json`, pointing at that commit), commit it too, and push `main`.
4. On GitHub, Releases > Draft a new release: tag `vx.y.z` (create it on publish), title `Orbie Studio x.y.z`, attach `dist/Orbie-Studio-Setup-x.y.z.exe` and `src/docs/Orbie Studio Quick Guide.pdf`, Publish.

Copies pick it up within 10 minutes.

Built with Electron, xterm.js, node-pty, marked and DOMPurify, used under their licenses.

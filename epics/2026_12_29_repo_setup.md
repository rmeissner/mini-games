# Plan: Repo setup for Mini Games

Component: entire repository (new project).

PR strategy: merge each

---

## Overview

Set up the repository for Mini Games, an installable PWA with mobile mini games. The result is a scaffold without games: a start page that can be installed, works offline and can be updated.

1. Repository conventions: code owners, agent instructions, README.
2. App shell: Vite, TypeScript and a static start page.
3. PWA support: manifest, icons, service worker and update prompt.
4. GitHub CI: type check and build on every PR.
5. Remove this plan.

---

## Architecture Decision

- **Client only.** The build output is static. There is no server and no backend API.
- **Vite and vanilla TypeScript.** Games draw to their own DOM or canvas, so a UI framework adds little at this point. One can be added later for menus.
- **`vite-plugin-pwa` (Workbox `generateSW`).** It generates the manifest and a service worker that precaches the build.
- **User-confirmed updates.** A new version is only activated when the user accepts a prompt, so a running game is never reloaded.
- **Hosting on Cloudflare**, which is already connected. The app is served from the domain root. A minimal `wrangler.jsonc` defines how the app is built and served, because Cloudflare's branch builds (`wrangler preview`) fail without it.
- **GitHub Actions for checks, Cloudflare for deployments.** CI checks the code independently of the hosting and does not deploy.
- **`AGENTS.md` is the only agent instructions file.** `CLAUDE.md` and `GEMINI.md` import it with `@AGENTS.md`.

### Alternatives Considered

- **React, Preact or Svelte:** more structure for menus, but a dependency that the scaffold does not need.
- **Hand-written service worker:** no dependency, but precaching and cache versioning would have to be maintained here.
- **Automatic updates (`autoUpdate`):** no prompt needed, but it reloads open pages and could interrupt a game.

---

## User Flow

- **Install:** the user opens the site and installs it through the browser. It then starts in its own window.
- **Offline:** after the first visit, the app starts without a network connection.
- **Update:** when a new version was downloaded, a prompt appears. "Update" activates it and reloads the page. "Later" hides the prompt until the next start.

### Page Layout

```
+--------------------------+
|                          |
|        Mini Games        |
|       No games yet.      |
|                          |
| +----------------------+ |
| | New version          | |
| | [Update]  [Later]    | |
| +----------------------+ |
+--------------------------+
```

---

## Tech Specs

- **Node:** 26 (`.nvmrc`), the Active LTS until October 2027.
- **Scripts:** `dev`, `typecheck`, `build` (type check and build to `dist/`), `preview`.
- **Manifest:** name `Mini Games`, `id`, `start_url` and `scope` set to `/`, `display: standalone`.
- **Icons:** SVG source, PNGs with 192px and 512px, a maskable 512px PNG and a 180px Apple touch icon.
- **Layout:** phone first, with safe-area insets and touch targets of at least 44px. Zoom stays enabled.
- **`wrangler.jsonc`:** worker name `mini-games`, a compatibility date, `build.command` set to `npm run build`, `assets.directory` set to `./dist` and an empty `previews` block. No worker script.
- **CI workflow:** runs on pull requests and pushes to `main`. Uses the Node version from `.nvmrc`, installs with `npm ci` and runs `npm run build`, which includes the type check. The token is read-only, actions are pinned to commit SHAs and outdated runs of a PR are cancelled.
- **Environment variables:** none.

Test cases, checked in a browser against the production build:

1. The browser reports no manifest or installability errors.
2. The start page loads offline after the first visit.
3. No update prompt is shown on the first visit.
4. "Later" hides the prompt and keeps the current version.
5. "Update" loads the new version.

---

## Implementation Phases

### Phase 1: Repository conventions

- **Depends on:** nothing
- **Can run in parallel:** no, phases 2 and 3 extend its docs
- **Files:** `.github/CODEOWNERS`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `README.md`

Set `@rmeissner` as code owner of all files. Add the project description and the conventions that do not depend on tooling.

### Phase 2: App shell

- **Depends on:** phase 1
- **Can run in parallel:** no
- **Files:** `.gitignore`, `.nvmrc`, `package.json`, `package-lock.json`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/style.css`, `wrangler.jsonc`, `AGENTS.md`, `README.md`

Add Vite, TypeScript, the static start page and the Cloudflare assets config. Document the commands and layout. The Cloudflare build must pass on this PR.

### Phase 3: PWA support

- **Depends on:** phase 2
- **Can run in parallel:** yes, with phase 4
- **Files:** `vite.config.ts`, `src/pwa.ts`, `src/main.ts`, `src/style.css`, `index.html`, `public/` (icons), `package.json`, `package-lock.json`, `tsconfig.json`, `AGENTS.md`, `README.md`

Add the manifest, icons, service worker and update prompt. Covers all user flows and test cases above. It touches more than 10 files, but several are icons or one-line changes.

### Phase 4: GitHub CI

- **Depends on:** phase 2
- **Can run in parallel:** yes, with phase 3
- **Files:** `.github/workflows/ci.yml`

Add the CI workflow. The check must pass on this PR.

### Phase 5: Remove the plan

- **Depends on:** phases 1 to 4
- **Can run in parallel:** no
- **Files:** `epics/2026_12_29_repo_setup.md`

Verify that every phase is implemented, then delete this file.

---

## Open Questions and Assumptions

- The Cloudflare project is assumed to use the default deploy and preview commands. It needs no build command, because `wrangler.jsonc` defines it.
- The Cloudflare check fails on the PRs for this plan and phase 1, because there is no app to deploy before phase 2.
- The icons are placeholders until there is a final design.
- A linter and a test runner are not part of this epic. They should be added with the first game, when there is logic to test, and then also run in CI.
- Making the CI check required for merging is a repository setting. The owner has to enable it after phase 4.
- At the time of planning, `npm audit` reports 4 moderate issues in the Workbox build tooling. They affect the build only and are not shipped. The only offered fix is a forced downgrade, so they are accepted for now.

# Mini Games

Installable PWA with mobile mini games. Purely client-side: no server, no backend APIs.
Stack: Vite, vanilla TypeScript (no UI framework), `vite-plugin-pwa` (Workbox),
Biome (linting and formatting), Vitest (tests).

This is the only agent instructions file to edit; `CLAUDE.md` and `GEMINI.md` just import it.

## Commands

- `npm ci`: install dependencies
- `npm run dev`: dev server (no service worker)
- `npm run typecheck`: type check only
- `npm run lint`: check lint rules and formatting; warnings fail too
- `npm run lint:fix`: apply safe fixes and formatting
- `npm test`: run the tests once
- `npm run build`: type check and build to `dist/`
- `npm run preview`: serve `dist/`; use this to test install, offline and update behaviour

`npm run lint`, `npm test` and `npm run build` should pass before committing.

## Layout

- `index.html`: app shell, head metadata and the HTML of all pages
- `src/main.ts`: entry point
- `src/games/`: one folder per game. `src/main.ts` only uses the `index.ts` of a game, whose setup function returns the pages of the game for the router.
  - `model/`: the game logic, plain TypeScript without DOM access
  - `session.ts`: the state of play and the actions of the player, without DOM access
  - `view/`: connects the session to the page. It changes a game only through the session. Input calls the session, the session reports the change, and one `render` draws the state, so nothing is read from the page to tell what is open. The exceptions are the focus, which follows a change, and the running time, which an interval updates.
  - A game in real time, e.g. Energy Grid, runs in frames: in each one, the view tells the session how much time has passed, and draws the state on a canvas. The model moves forward in fixed steps, so the result does not depend on how fast the device draws. Effects that do not matter for the rules, e.g. sparks, are kept in `view/`.
  - Energy Grid has two modes, the arena and Survival Mode. What differs is in a `Match` (`match.ts`), which `arena.ts` and `survival.ts` create. The session does not know the modes. Power-ups change copies of the node types for a run, so they never reach the arena.
  - Dependencies go one way: view → session → model, never the reverse. `view/` may also import types and reading functions from `model/`.
- `src/router.ts`: shows the page of `index.html` that belongs to the URL hash. A page is a section with `data-page` and an `<h1 tabindex="-1">`; links to a parent page have `data-back`. A menu starts with a `<header class="top-bar">`; a game has the class `game` and designs its page freely.
- `src/dom.ts`: DOM helpers that every game can use
- `src/time.ts`: how a time or an age is shown, the same everywhere
- `src/build-info.ts`: the commit and the age of the build on the start page; `vite.config.ts` sets both
- `src/pwa.ts`: service worker registration and update prompt
- `src/style.css`: global styles; styles of a game are in its folder
- `src/theme.css`: the colors of the app; colors that only a game needs are in the `theme.css` of its folder
- `vite.config.ts`: web app manifest and service worker config
- `public/`: files served as-is, including icons
- `wrangler.jsonc`: how Cloudflare builds and serves the app, including branch previews

## Conventions

- Write named functions as `function` declarations; use arrow functions only for callbacks passed directly to a call and for returned closures.
- State is kept in one of three ways.
  - **A simple game that is saved**, e.g. Sudoku, is plain data: an interface with only `readonly` fields and lists. Only the functions next to it change it, e.g. `setCell(game, …)` in `game.ts`; all other files call these. So it is saved as JSON as it is, and works right after loading. `storage.ts` checks loaded data before it is used.
  - **The parts of a game that have their own behavior**, e.g. the nodes and balls of Energy Grid, are classes. What changes is in one private, plain `state` object, so it could be saved easily. Getters offer what others need, and only the methods of the class change it. Others get a type without those methods, e.g. `ReadonlyGame` for the view.
  - **State that is not saved**, e.g. a timer or a session, is hidden in a `create…` function, which returns the functions that use it. If others need to read the state, it is offered to them as `readonly`.
- Colors belong in a `theme.css`, as variables named by their purpose. All other styles only use these variables. `theme-color` in `index.html` must equal `--color-background`. A second theme only sets these variables again, e.g. for `:root[data-theme="light"]`, in the same files; a toggle sets that attribute and `theme-color`.
- Everything must work offline. Bundle or self-host assets; do not load them from CDNs.
- File types not covered by `globPatterns` in `vite.config.ts` are not available offline. Extend it when adding new ones (e.g. audio).
- Updates are applied only when the user accepts the prompt, so a running game is never reloaded.
- Design for phones first: touch input, portrait and landscape, safe-area insets, targets of at least 44px.
- Do not use viewport heights such as `dvh`, which can be wrong in the installed app after a reload. Heights come from `html` with `100%`. A game never scrolls: its board takes the room that is left, with `cqw` and `cqh` where a number is needed.
- Do not disable zoom globally; set `touch-action` on the game surface instead.
- Keep `id` in the manifest unchanged, as it identifies existing installs.
- `public/icon.svg` is the icon source. When it changes, re-export the PNGs. `icon-maskable-512.png` and `apple-touch-icon.png` need a full-bleed background.

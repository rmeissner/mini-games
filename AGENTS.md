# Mini Games

Installable PWA with mobile mini games. Purely client-side: no server, no backend APIs.
Stack: Vite, vanilla TypeScript (no UI framework). `vite-plugin-pwa` (Workbox) is planned.

This is the only agent instructions file to edit; `CLAUDE.md` and `GEMINI.md` just import it.

## Commands

- `npm ci`: install dependencies
- `npm run dev`: dev server
- `npm run typecheck`: type check only
- `npm run build`: type check and build to `dist/`
- `npm run preview`: serve `dist/`

Run `npm run build` before committing.

## Layout

- `index.html`: app shell and head metadata
- `src/main.ts`: entry point
- `src/style.css`: global styles
- `wrangler.jsonc`: how Cloudflare builds and serves the app, including branch previews

## Conventions

- Everything must work offline. Bundle or self-host assets; do not load them from CDNs.
- Updates are applied only when the user accepts a prompt, so a running game is never reloaded.
- Design for phones first: touch input, portrait and landscape, safe-area insets, targets of at least 44px.
- Do not disable zoom globally; set `touch-action` on the game surface instead.

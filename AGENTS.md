# Mini Games

Installable PWA with mobile mini games. Purely client-side: no server, no backend APIs.
Planned stack: Vite, vanilla TypeScript (no UI framework), `vite-plugin-pwa` (Workbox).

This is the only agent instructions file to edit; `CLAUDE.md` and `GEMINI.md` just import it.

## Conventions

- Everything must work offline. Bundle or self-host assets; do not load them from CDNs.
- Updates are applied only when the user accepts a prompt, so a running game is never reloaded.
- Design for phones first: touch input, portrait and landscape, safe-area insets, targets of at least 44px.
- Do not disable zoom globally; set `touch-action` on the game surface instead.

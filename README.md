# Mini Games

Installable PWA with mobile mini games. It runs entirely in the browser and is designed to work offline.

There are no games yet, and offline support and installation are not in place yet.

## Development

Requires Node.js 26 (see `.nvmrc`).

```sh
npm ci
npm run dev      # dev server
npm run build    # type check and build to dist/
npm run preview  # serve the build
```

The build in `dist/` is static and expects to be served from the domain root.

See [AGENTS.md](AGENTS.md) for project structure and conventions.

## License

[Apache-2.0](LICENSE)

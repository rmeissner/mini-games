# Mini Games

Installable PWA with mobile mini games. It runs entirely in the browser, can be installed and works offline.

## Games

- **Sudoku:** generated puzzles (Easy, Medium, Hard and Expert) that can be solved by logic, without guessing. All numbers are noted as possible at the start, to be crossed off or added again, and changes can be undone. Holding Erase removes all entered numbers, or all notes while notes are being made. A hint shows the next number and the techniques that lead to it, or helps to find and undo mistakes. Numbers that are twice in a row, column or box are marked at once. A full board is checked automatically, and a result screen shows the outcome, the time and the best time. Wrong numbers are marked and can be undone back to the last board without a mistake. An unfinished game is saved on the device and can be continued later. The time played is shown, and the best time of each difficulty solved without hints is kept. Three free checks per game tell whether there are mistakes, and the game still counts for the best time.

## Development

Requires Node.js 26 (see `.nvmrc`).

```sh
npm ci
npm run dev      # dev server, without service worker
npm run build    # type check and build to dist/
npm run preview  # serve the build, including the service worker
```

The build in `dist/` is static and expects to be served over HTTPS from the domain root.

See [AGENTS.md](AGENTS.md) for project structure and conventions.

## License

[Apache-2.0](LICENSE)

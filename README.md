# Mini Games

Installable PWA with mobile mini games. It runs entirely in the browser, can be installed and works offline.

## Games

- **Sudoku:** generated puzzles (Easy, Medium, Hard and Expert) that can be solved by logic, without guessing. Possible numbers can be noted and changes undone. A hint shows the next number and the techniques that lead to it, or helps to find and undo mistakes. Numbers that are twice in a row, column or box are marked at once. A full board is checked automatically, and a result screen shows the outcome, the time and the best time. Wrong numbers are marked and can be undone back to the last board without a mistake. An unfinished game is saved on the device and can be continued later. The time played is shown, and the best time of each difficulty solved without hints is kept. Three free checks per game tell whether there are mistakes, and the game still counts for the best time.
- **Energy Grid:** two players own energy nodes that are connected by paths, and play in real time. Nodes produce energy, and each player decides where theirs send it. Energy travels as balls, which cancel out those of the other player and capture other nodes. Dragging from a node to another one sends there, also across several own nodes, which the balls pass. Dragging into empty space lets the node store its energy. Holding a node before the drag sends all it has collected as one strong ball. A full node, or a main node that is half full, can spend its energy on an upgrade, so that it holds more, and produces and sends more. The first upgrade also decides what it becomes: a defense node loses less when attacked, a cannon has fast discharges, a shield blocks or weakens balls but produces less, and a link makes a node next to it stronger. A captured node starts again without upgrades. Who loses their main node loses the game. There is one level so far, against the computer.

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

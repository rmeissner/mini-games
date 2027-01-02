# Mini Games

Installable PWA with mobile mini games. It runs entirely in the browser, can be installed and works offline. The bottom of the start page shows which build is running and how old it is.

## Games

- **Sudoku:** generated puzzles (Easy, Medium, Hard and Expert) that can be solved by logic, without guessing. Possible numbers can be noted and changes undone. A hint shows the next number and the techniques that lead to it, or helps to find and undo mistakes. Numbers that are twice in a row, column or box are marked at once. A full board is checked automatically, and a result screen shows the outcome, the time and the best time. Wrong numbers are marked and can be undone back to the last board without a mistake. An unfinished game is saved on the device and can be continued later. The time played is shown, and the best time of each difficulty solved without hints is kept. Three free checks per game tell whether there are mistakes, and the game still counts for the best time.
- **Energy Grid:** you and the computer own energy nodes that are connected by paths, and play in real time. Nodes produce energy, and each player decides where theirs send it. Energy travels as balls, which cancel out those of other players and capture other nodes. Dragging from a node to another one sends there, also across several nodes: balls pass your own ones, and capture the others on the way. Dragging into empty space lets the node store its energy. Holding a node before the drag sends all it has collected as one strong ball. A full node, or a main node that is half full, can spend its energy on an upgrade, so that it holds more, and produces and sends more. The first upgrade also decides what it becomes: a defense node loses less when attacked, a cannon has fast discharges, a shield blocks or weakens balls but produces less, and a link makes a node next to it stronger. A captured node starts again without upgrades. At level 5, a main node can protect a node with a shield for 5 seconds, once a minute: only energy of its player gets in. Who loses their main node loses the game. The game runs at three speeds, slow, normal and fast, and remembers the last one. During a pause, the board stays visible for planning. The computer plays on four difficulties, always by the same rules as you. There are five maps: an intro, a diamond, one with a switch that closes paths when it is captured, one against two computers, and a generated one that is new each time. The fastest win is kept for each map and difficulty. In Survival Mode, there is no computer. Waves of energy come in from outside and fly to your main node, each stronger than the last one, until you lose. Nodes can be upgraded without a limit there. The energy of the waves that is destroyed is collected, and buys power-ups, which stay for all later runs of Survival Mode, and can be reset. The best wave is kept.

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

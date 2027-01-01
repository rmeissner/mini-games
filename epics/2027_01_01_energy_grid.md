# Plan: Energy Grid

Component: new game in `src/games/energy-grid/`, plus its pages in `index.html` and its link on the start page.

PR strategy: merge each

---

## Overview

Add a second game. Two players own energy nodes in a grid of paths. Nodes produce energy, and each player decides where the energy of their nodes flows, to capture neutral nodes and finally the main node of the opponent.

The first version has one fixed level, "Level 1", played in real time against a simple computer player.

1. Rules: the level and everything that happens to energy, without a page.
2. Computer player: picks paths for the opponent.
3. Board: the level can be seen and played, against an opponent that does nothing yet.
4. Full game: the computer plays, with pause, result and restart.
5. Graphics: moving energy and effects.
6. Remove this plan.

---

## Rules of the Game

- **Players:** you and the computer, each with an own color. The rules do not assume that there are only two.
- **Nodes** have a capacity (the most energy they hold) and a production rate (energy per second). Each player starts with one main node, and all others are neutral and empty.
- **Production:** only owned nodes produce.
- **Flow:** an owned node sends energy along one path at a time, or along none. Tapping another path changes the direction, and tapping the same path again stops it.
  - Sending uses up what is stored, at 6 energy per second at most. Once the store is empty, what is produced and received is passed on.
  - A node that does not send charges up to its capacity. What does not fit is lost.
- **Meeting energy cancels out**, on a path and in a node. If both ends of a path send to each other, only the surplus of the stronger one arrives.
- **Capturing a neutral node:** it remembers how much energy of which player it holds. Energy of another player first cancels that out. When it is full, it belongs to the player who filled it.
- **Losing a node:** if more opposing energy arrives than the node has, it becomes neutral, stops sending, and the surplus starts to charge it. A node that is empty because it sent everything away is still owned, but easy to take.
- **Winning:** whoever makes the main node of the opponent neutral wins. If both fall at the same moment, you win.

So sending everything is fast, but leaves the node without protection. That is the main decision of the game.

### Level 1

The same for both sides, in 3 columns and 5 rows, which fits a phone in portrait:

```
          [C]            C  main node of the computer
         /   \           Y  your main node
      (a)     (a)        a  outer node
      /  \   /  \        b  center node
   (a)    (b)    (a)
      \  /   \  /
      (a)     (a)
         \   /
          [Y]
```

| Node | Capacity | Production per second | Energy at the start |
|---|---|---|---|
| Main | 50 | 3 | 25 |
| Outer | 20 | 1 | 0 |
| Center | 30 | 3 | 0 |

The center is worth more, so there is a reason to fight for it. These are first values, to be tuned by playing.

---

## Architecture Decision

The game follows the structure of `AGENTS.md`: view → session → model, in one folder, with its colors in its own `theme.css`.

```
taps, keys ---> session ---- uses ----> model (level, game, computer)
                   ^   |
  time since the   |   | state has changed
  last frame       |   v
                 view: draws the board
```

- **Time is an input.** The model has no clock. `advance(game, seconds)` moves the game forward in fixed steps of 0.1 seconds. So the same inputs always give the same game on every phone, and tests need no waiting.
- **The view drives the time** with `requestAnimationFrame`, and tells the session how much time has passed. Nothing runs while the app is in the background.
- **Each step is calculated from the state before it**, for all nodes at once. So no player has an advantage because their node comes first.
- **The computer plays by the same rules.** It reads the game and calls the same function as you to set a flow.
- **The board is an SVG.** It stays sharp in every size, takes its colors from the theme, and its nodes can be tapped, focused and tested like buttons. The elements are created once per level, and only their attributes change while playing.
- **The game is not saved.** A level takes a few minutes. Leaving the page ends it.

### Alternatives Considered

- **Canvas** instead of SVG: faster with thousands of moving objects, but this game has about 20. It would need its own tap detection, color handling and accessibility.
- **A game engine:** adds a lot of weight for a board that barely moves.
- **Energy as separate packets** that travel along the path: nicer to look at, but makes the rules harder to follow and test. Energy arrives at once instead, and the animation only shows that it flows.
- **Turns:** decided against, the game is in real time.

---

## User Flow

1. The start page lists "Energy Grid" next to "Sudoku".
2. Its page explains the rules in a few sentences and offers "Level 1".
3. The level starts at once. Tap one of your nodes to select it. Its possible paths are highlighted.
4. Tap a connected node to send energy there. Tap it again with the same node selected to stop.
5. Pause stops the time and covers the board. This also happens when the app goes to the background.
6. At the end a dialog shows "You won" or "You lost" and the time, with "Play again" and "Back".

With a keyboard, nodes are reached with Tab and chosen with Enter or Space.

### Page Layout

```
+---------------------------+   +---------------------------+
| ‹ Mini Games              |   | ‹ Back   Level 1    0:42  |
|        Energy Grid        |   |                           |
|                           |   |            (50)           |
| Send energy along the     |   |           /    \          |
| paths, charge nodes to    |   |        (12)    (20)       |
| own them, and drain the   |   |        /  \    /  \       |
| main node of the other    |   |     (0)    (30)   (4)     |
| player.                   |   |        \  /    \  /       |
|                           |   |        (20)    (8)        |
| [        Level 1        ] |   |           \    /          |
|                           |   |            (31)           |
|                           |   |                           |
|                           |   | [          Pause        ] |
+---------------------------+   +---------------------------+
```

---

## Tech Specs

- **Addresses:** `#energy-grid` and `#energy-grid/level-1`. Opening the second one directly starts the level.
- **Files** in `src/games/energy-grid/`:
  - `model/level.ts`: what a level is, and Level 1
  - `model/game.ts`: the state of a game and its rules (`createGame`, `setFlow`, `advance`)
  - `model/computer.ts`: the moves of the computer player
  - `session.ts`: selected node, pause, result, and the actions of the player
  - `view/page.ts`, `view/board.ts`, `view/result.ts`, `view/energy-grid.css`
  - `theme.css`: colors of the two players, neutral nodes and paths
  - `index.ts`: offers `setupEnergyGrid`, used by `src/main.ts`
- **Computer player:** once every 2 seconds, it decides for each of its nodes:
  1. Under attack and nearly empty: stop sending.
  2. Next to a node that it does not own: send to the one that needs the least energy to take.
  3. Otherwise: send towards the closest own node that is next to such a node.

  It always chooses the same in the same situation, so it can be tested.
- **Not by color alone:** main nodes have their own shape, and nodes of the computer a different outline, so that the players can be told apart without seeing the colors.
- **Screen readers:** each node says its owner, its energy and where it sends to. The changing numbers are not announced by themselves.
- **Less motion:** if the phone is set to reduce motion, flows are shown by arrows only.
- **No new dependencies.** No new file types, so everything is available offline.

---

## Implementation Phases

Each phase is one PR of about 300 lines, including tests.

### Phase 1: Rules

Covers all rules above and Level 1, without a page.

- **Files:** `model/level.ts`, `model/game.ts`, `model/game.test.ts`
- **Tests:** charging, capturing, cancelling on a path and in a node, losing a node, an empty node stays owned, full nodes, winning, and that both sides have the same chances. Level 1: paths connect existing nodes, all nodes can be reached, both sides are equal.
- **Depends on:** nothing

### Phase 2: Computer Player

Covers the choice of paths for the opponent.

- **Files:** `model/computer.ts`, `model/computer.test.ts`
- **Tests:** each of the three rules, never makes an invalid move, and wins Level 1 against a player who does nothing.
- **Depends on:** 1. **Can run in parallel with** 3.

### Phase 3: Board

Covers opening the level, seeing the nodes charge, and sending energy. The opponent does nothing yet, so the level can be played and won, but the board then only stops.

- **Files:** `index.html`, `src/main.ts`, `index.ts`, `session.ts`, `view/page.ts`, `view/board.ts`, `view/energy-grid.css`, `theme.css`, and tests of the session and the page
- **Tests:** selecting, sending, changing and stopping, nodes of others cannot be used, leaving the page stops the time.
- **Depends on:** 1. **Can run in parallel with** 2.

### Phase 4: Full Game

Covers the computer playing, the time, pause, result and "Play again".

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/result.ts`, styles and tests
- **Tests:** the computer moves every 2 seconds, pausing by button and by leaving the app, both results, and a new game after the end.
- **Depends on:** 2 and 3. **Can run in parallel with** 5.

### Phase 5: Graphics

Covers how the board looks: energy moving along the paths, nodes that fill up with their color, a glow for main nodes, and a short pulse when a node is captured. Reduced motion is respected.

- **Files:** `view/board.ts`, `view/energy-grid.css`, `theme.css`
- **Tests:** mostly looked at in the browser, in three screen sizes, with screenshots in the PR.
- **Depends on:** 3. **Can run in parallel with** 4, which changes other parts of the view.

### Phase 6: Remove the Plan

Check that every phase is done, mention the game in `README.md`, update `AGENTS.md` where the game needs it (e.g. the frame loop), and remove this file.

- **Depends on:** all others

---

## Open Questions and Assumptions

Decided: a simple computer as the opponent, real time, one path per node, drained nodes become neutral first, and the main node decides the game.

Assumptions, please object if one is wrong:

- You are at the bottom of the board, in cyan, and the computer is at the top, in pink.
- Neutral nodes produce nothing. Their production only starts once they are owned.
- Sending uses the stored energy too, and not only what is produced.
- Energy sent to a full node of your own is lost. It is not held back.
- There is no draw. A level in which nobody gets ahead goes on until you leave it.
- The HTML of the pages stays in `index.html`, as for Sudoku.

Not part of this epic: more levels, more than two players, difficulty, best times, saving a running game, sound, and choosing a path by dragging.

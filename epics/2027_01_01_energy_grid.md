# Plan: Energy Grid

Component: new game in `src/games/energy-grid/`, plus its pages in `index.html` and its link on the start page.

PR strategy: merge each

---

## Overview

Add a second game. Two players own energy nodes in a grid of paths. Nodes produce energy, and each player decides where the energy of their nodes flows, to capture neutral nodes and finally the main node of the opponent.

The first version has one fixed level, "Level 1", played in real time against a simple computer player.

1. Nodes: the level, and how nodes are charged, captured and lost.
2. Balls: the energy that moves between the nodes.
3. Computer player: picks paths for the opponent.
4. Board: the level can be seen and played, against an opponent that does nothing yet.
5. Full game: the computer plays, with pause, result and restart.
6. Graphics: effects that make it look nice.
7. Remove this plan.

---

## Rules of the Game

- **Players:** you and the computer, each with an own color. The rules do not assume that there are only two.
- **Nodes** have a capacity (the most energy they hold) and a production rate (energy per second). Each player starts with one main node, and all others are neutral and empty.
- **Production:** only owned nodes produce.
- **Flow:** an owned node sends energy along one path at a time, or along none. Tapping another path changes the direction, and tapping the same path again stops it.
  - Sending uses up what is stored. Once the store is empty, what is produced and received is passed on.
  - A node that does not send charges up to its capacity. What does not fit is lost.
- **Balls:** energy travels as balls. Each ball is 1 energy of one player.
  - A node sends up to 4 balls per second, and a ball needs 1.5 seconds for a path, so that you can see it coming.
  - A ball that is on its way always continues, even if its node changes direction or is lost.
  - If balls of different players meet on a path, they cancel each other out, one for one. Balls of the same player pass each other.
- **Capturing a neutral node:** it remembers how much energy of which player it holds. A ball of another player cancels out 1 of that first. When it is full, it belongs to the player who filled it.
- **Losing a node:** if a ball of another player arrives while the node has no energy left to cancel it out, the node becomes neutral, stops sending, and the ball starts to charge it. A node that is empty because it sent everything away is still owned, but easy to take.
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

- **Time is an input.** The model has no clock. `advance(game, seconds)` moves the game forward in fixed steps of 1/60 second, which is short enough for balls to move smoothly. So the same inputs always give the same game on every phone, and tests need no waiting.
- **The view drives the time** with `requestAnimationFrame`, and tells the session how much time has passed. Nothing runs while the app is in the background.
- **Each step is calculated from the state before it**, for all nodes at once. So no player has an advantage because their node comes first.
- **Balls are part of the game, not of the drawing.** Each one is an entry in the state of the game, with its player, its path, its direction and how far it has come. The view only draws them where they are. So later mechanics can act on a single ball: a shield can stop it, and a cannon can shoot at it or send a different kind of ball. None of this is prepared beyond the list of balls itself.
- **Nodes and balls are separate files.** A node only knows that energy of a player arrives, and not where from. So it does not need to change when something else than a path delivers energy.
- **The computer plays by the same rules.** It reads the game and calls the same function as you to set a flow.
- **The board is an SVG.** It stays sharp in every size, takes its colors from the theme, and its nodes can be tapped, focused and tested like buttons. Nodes and paths are created once per level, and only their attributes change while playing. Balls reuse their elements, as there can be about 50 of them at once, and up to 150 at most.
- **The game is not saved.** A level takes a few minutes. Leaving the page ends it.

### Alternatives Considered

- **Canvas** instead of SVG: faster with thousands of moving objects, but this game has at most about 150. It would need its own tap detection, color handling and accessibility. As the view only draws the state, the balls can move to a canvas later if they become too many.
- **A game engine:** adds a lot of weight for circles that move along lines.
- **Energy that arrives at once**, with an animation that only looks like movement: simpler, but nothing could happen to the energy on its way. Shields and cannons would then mean rewriting the rules.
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
  - `model/node.ts`: what a node holds, and what happens when it produces or receives energy
  - `model/ball.ts`: how balls move and cancel each other out
  - `model/game.ts`: the state of a game with its nodes and balls (`createGame`, `setFlow`, `advance`)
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
- **Less motion:** if the phone is set to reduce motion, there are no effects. The balls still move, as they are the game itself. An arrow on the path also shows the direction.
- **No new dependencies.** No new file types, so everything is available offline.

---

## Implementation Phases

Each phase is one PR of about 300 lines, including tests.

### Phase 1: Nodes

Covers Level 1, and how nodes produce, are charged, captured and lost. Energy can arrive at a node, but nothing sends it yet.

- **Files:** `model/level.ts`, `model/node.ts` and their tests
- **Tests:** production up to the capacity, charging, capturing, cancelling in a node, losing a node, an empty node stays owned. Level 1: paths connect existing nodes, all nodes can be reached, both sides are equal.
- **Depends on:** nothing

### Phase 2: Balls

Covers setting a flow, sending balls, moving them, cancelling on a path, arriving, and winning. With this, the rules are complete.

- **Files:** `model/ball.ts`, `model/game.ts` and their tests
- **Tests:** how many balls are sent and when they arrive, changing and stopping a flow, balls keep moving after their node is lost, balls that meet, balls of the same player pass, winning, and that both sides have the same chances.
- **Depends on:** 1

### Phase 3: Computer Player

Covers the choice of paths for the opponent.

- **Files:** `model/computer.ts`, `model/computer.test.ts`
- **Tests:** each of the three rules, never makes an invalid move, and wins Level 1 against a player who does nothing.
- **Depends on:** 2. **Can run in parallel with** 4.

### Phase 4: Board

Covers opening the level, seeing the nodes charge and the balls move, and sending energy. The opponent does nothing yet, so the level can be played and won, but the board then only stops.

- **Files:** `index.html`, `src/main.ts`, `index.ts`, `session.ts`, `view/page.ts`, `view/board.ts`, `view/energy-grid.css`, `theme.css`, and tests of the session and the page
- **Tests:** selecting, sending, changing and stopping, nodes of others cannot be used, leaving the page stops the time.
- **Depends on:** 2. **Can run in parallel with** 3.

### Phase 5: Full Game

Covers the computer playing, the time, pause, result and "Play again".

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/result.ts`, styles and tests
- **Tests:** the computer moves every 2 seconds, pausing by button and by leaving the app, both results, and a new game after the end.
- **Depends on:** 3 and 4. **Can run in parallel with** 6.

### Phase 6: Graphics

Covers how the board looks: glowing balls, nodes that fill up with their color, a glow for main nodes, a spark where balls cancel out, and a short pulse when a node is captured. Reduced motion is respected.

- **Files:** `view/board.ts`, `view/energy-grid.css`, `theme.css`
- **Tests:** mostly looked at in the browser, in three screen sizes, with screenshots in the PR. Also that it runs smoothly with 150 balls.
- **Depends on:** 4. **Can run in parallel with** 5, which changes other parts of the view.

### Phase 7: Remove the Plan

Check that every phase is done, mention the game in `README.md`, update `AGENTS.md` where the game needs it (e.g. the frame loop), and remove this file.

- **Depends on:** all others

---

## Open Questions and Assumptions

Decided: a simple computer as the opponent, real time, one path per node, drained nodes become neutral first, the main node decides the game, and energy travels as balls that later mechanics can act on.

Assumptions, please object if one is wrong:

- You are at the bottom of the board, in cyan, and the computer is at the top, in pink.
- Neutral nodes produce nothing. Their production only starts once they are owned.
- Sending uses the stored energy too, and not only what is produced.
- Energy sent to a full node of your own is lost. It is not held back.
- All balls have the same speed and the same energy.
- There is no draw. A level in which nobody gets ahead goes on until you leave it.
- The HTML of the pages stays in `index.html`, as for Sudoku.

Not part of this epic: shields, cannons, more levels, more than two players, difficulty, best times, saving a running game, sound, and choosing a path by dragging.

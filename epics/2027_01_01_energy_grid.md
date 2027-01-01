# Plan: Energy Grid

Component: new game in `src/games/energy-grid/`, plus its pages in `index.html` and its link on the start page.

PR strategy: stacked. A phase starts once Codex has reviewed the one before, and its PR targets the branch of that one.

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
7. Discharge: a node sends all it has collected as one strong ball.
8. Remove this plan.

---

## Rules of the Game

- **Players:** you and the computer, each with an own color. The rules do not assume that there are only two.
- **Nodes** have a capacity (the most energy they hold) and a production rate (energy per second). Each player starts with one main node, and all others are neutral and empty.
- **Production:** only owned nodes produce.
- **Flow:** an owned node sends energy along one path at a time, or along none. Tapping another path changes the direction, and tapping the same path again stops it.
  - Sending uses up what is stored. Once the store is empty, what is produced and received is passed on.
  - A node that does not send charges up to its capacity. What does not fit is lost.
- **Balls:** energy travels as balls. Each ball belongs to a player, and has its own energy and speed.
  - A node that sends gives off 2 balls per second. Each has 1 energy and needs 5 seconds for a path, so that you can see it coming and react.
  - A ball that is on its way always continues, even if its node changes direction or is lost.
  - If balls of different players meet on a path, their energy cancels out. The stronger ball continues with what is left, and both are gone if they were equal. Balls of the same player pass each other.
- **Discharge:** a node can send everything it has collected as a single ball with that much energy. It can break through a stream of small balls, but leaves the node empty.
- **Capturing a neutral node:** it remembers how much energy of which player it holds. A ball of another player cancels that out first, and charges it with what is left of the ball. When it is full, it belongs to the player who filled it.
- **Losing a node:** if a ball of another player has more energy than the node, the node becomes neutral, stops sending, and is charged with what is left of the ball. A node that is empty because it sent everything away is still owned, but easy to take.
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
| Main | 30 | 1 | 15 |
| Outer | 10 | 0.5 | 0 |
| Center | 20 | 1 | 0 |

The center is worth more, so there is a reason to fight for it. These are first values, to be tuned by playing.

---

## Architecture Decision

The game follows the structure of `AGENTS.md`: view → session → model, in one folder, with its colors in its own `theme.css`.

```
taps ---------> session ---- uses ----> model (level, game, computer)
                   ^   |
  time since the   |   | state has changed
  last frame       |   v
                 view: draws the board on a canvas
```

- **Time is an input.** The model has no clock. `advance(game, seconds)` moves the game forward in fixed steps of 1/60 second, which is short enough for balls to move smoothly. So the same inputs always give the same game on every phone, and tests need no waiting.
- **The view drives the time** with `requestAnimationFrame`, and tells the session how much time has passed. Nothing runs while the app is in the background.
- **Each step is calculated from the state before it**, for all nodes at once. So no player has an advantage because their node comes first.
- **Balls are part of the game, not of the drawing.** Each one is an entry in the state of the game, with its player, energy, speed, path, direction and how far it has come. The view only draws them where they are. So later mechanics can act on a single ball: a shield can stop it, and a cannon can shoot at it or send a fast one. The rules for meeting balls work with any energy and speed from the start, also if a fast ball catches up with a slower one of another player. Nothing else is prepared for shields and cannons.
- **Nodes and balls are separate files.** A node only knows that energy of a player arrives, and not where from. So it does not need to change when something else than a path delivers energy.
- **The computer plays by the same rules.** It reads the game and calls the same function as you to set a flow.
- **The board is drawn on a canvas**, with the 2D functions of the browser. There can be up to 90 balls at once in Level 1, each moving in every frame, and glow, sparks, shields and cannons would add more. Moving that many page elements would be slow on weaker phones.
  - `view/board.ts` only reads the state and draws it. The rules know nothing about how they are drawn, so it can be replaced by a graphics engine without touching them.
  - The colors come from `theme.css`, and are read once when the level opens.
- **Taps are detected on the canvas**, for touch and mouse. `view/input.ts` turns the position of a pointer into the node below it, with some room around it, so that a finger hits it easily. It then calls the session. The same can later find a ball, or the nodes that a finger is dragged across. The buttons around the board, e.g. "Pause", are normal buttons.
- **The game is not saved.** A level takes a few minutes. Leaving the page ends it.

### Alternatives Considered

- **Invisible buttons on top of the canvas** for the nodes: would also work with a keyboard and a screen reader, which this game does not support for now. They cannot be used for dragging and for moving balls.
- **SVG or other page elements** for the balls: easier to style and test, but the browser has to lay out each ball in every frame.
- **A graphics engine**, e.g. PixiJS: draws thousands of objects with effects on the graphics chip. But it would be by far the largest part of the app, which has to load and work offline, and circles and lines do not need it. It is worth another look if there are many effects or several hundred objects.
- **A game engine**, e.g. Phaser: also brings its own game loop, input and scenes, which overlap with the session and the router.
- **Energy that arrives at once**, with an animation that only looks like movement: simpler, but nothing could happen to the energy on its way. Shields and cannons would then mean rewriting the rules.
- **Turns:** decided against, the game is in real time.

---

## User Flow

1. The start page lists "Energy Grid" next to "Sudoku".
2. Its page lists the levels, for now only "Level 1".
3. The level starts at once. Tap one of your nodes to select it. Its possible paths are highlighted.
4. Tap a connected node to send energy there. Tap it again with the same node selected to stop.
5. Tap "Discharge" and then a connected node to send everything the selected node has collected as one ball.
6. Pause stops the time and covers the board. This also happens when the app goes to the background.
7. At the end a dialog shows "You won" or "You lost" and the time, with "Play again" and "Back".

### Page Layout

```
+---------------------------+   +---------------------------+
| ‹ Mini Games              |   | ‹ Back   Level 1    0:42  |
|        Energy Grid        |   |                           |
|                           |   |            (50)           |
| [        Level 1        ] |   |           /    \          |
|                           |   |        (12)    (20)       |
|                           |   |        /  \    /  \       |
|                           |   |     (0)    (30)   (4)     |
|                           |   |        \  /    \  /       |
|                           |   |        (20)    (8)        |
|                           |   |           \    /          |
|                           |   |            (31)           |
|                           |   |                           |
|                           |   | [ Discharge ]  [ Pause ]  |
+---------------------------+   +---------------------------+
```

---

## Tech Specs

- **Addresses:** `#energy-grid` and `#energy-grid/level-1`. Opening the second one directly starts the level.
- **Files** in `src/games/energy-grid/`:
  - `model/level.ts`: what a level is, and Level 1
  - `model/node.ts`: what a node holds, and what happens when it produces or receives any amount of energy
  - `model/ball.ts`: how balls move and cancel each other out
  - `model/game.ts`: the state of a game with its nodes and balls (`createGame`, `setFlow`, `discharge`, `advance`)
  - `model/computer.ts`: the moves of the computer player
  - `session.ts`: selected node, pause, result, and the actions of the player
  - `view/page.ts`, `view/input.ts` (finds what was tapped), `view/board.ts` (the canvas), `view/result.ts`, `view/energy-grid.css`
  - `theme.css`: colors of the two players, neutral nodes and paths
  - `index.ts`: offers `setupEnergyGrid`, used by `src/main.ts`
- **Computer player:** once every 2 seconds, it decides for each of its nodes:
  1. Under attack and nearly empty: stop sending.
  2. Next to a node that it does not own: send to the one that needs the least energy to take.
  3. Otherwise: send towards the closest own node that is next to such a node.

  It always chooses the same in the same situation, so it can be tested.
- **Not by color alone:** main nodes have their own shape, and nodes of the computer a different outline, so that the players can be told apart without seeing the colors.
- **Less motion:** if the phone is set to reduce motion, there are no effects. The balls still move, as they are the game itself. An arrow on the path also shows the direction.
- **No new dependencies.** No new file types, so everything is available offline.

---

## Implementation Phases

Each phase is one PR of about 300 lines, including tests.

### Phase 1: Nodes

Covers Level 1, and how nodes produce, are charged, captured and lost. Energy can arrive at a node, but nothing sends it yet.

- **Files:** `model/level.ts`, `model/node.ts` and their tests
- **Tests:** production up to the capacity, charging, capturing, cancelling in a node, losing a node to small and to large amounts, an empty node stays owned. Level 1: paths connect existing nodes, all nodes can be reached, both sides are equal.
- **Depends on:** nothing

### Phase 2: Balls

Covers setting a flow, sending balls, moving them, cancelling on a path, arriving, and winning. With this, the rules are complete.

- **Files:** `model/ball.ts`, `model/game.ts` and their tests
- **Tests:** how many balls are sent and when they arrive, changing and stopping a flow, balls keep moving after their node is lost, balls that meet with the same and with different energy, a fast ball that catches up, balls of the same player pass, winning, and that both sides have the same chances.
- **Depends on:** 1

### Phase 3: Computer Player

Covers the choice of paths for the opponent.

- **Files:** `model/computer.ts`, `model/computer.test.ts`
- **Tests:** each of the three rules, never makes an invalid move, and wins Level 1 against a player who does nothing.
- **Depends on:** 2. **Can run in parallel with** 4.

### Phase 4: Board

Covers opening the level, seeing the nodes charge and the balls move, and sending energy. The opponent does nothing yet, so the level can be played and won, but the board then only stops.

It has two PRs, as one would be too large: first the pages and the board to look at (4a), then tapping, balls and the direction (4b).

- **Files:** `index.html`, `src/main.ts`, `index.ts`, `session.ts`, `view/page.ts`, `view/input.ts`, `view/board.ts`, `view/energy-grid.css`, `theme.css`, and tests of the session and the page
- **Tests:** selecting, sending, changing and stopping, nodes of others cannot be used, taps next to a node and between two nodes, leaving the page stops the time. The canvas itself is checked in the browser, with screenshots in the PR.
- **Depends on:** 2. **Can run in parallel with** 3.

### Phase 5: Full Game

Covers the computer playing, the time, pause, result and "Play again".

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/result.ts`, styles and tests
- **Tests:** the computer moves every 2 seconds, pausing by button and by leaving the app, both results, and a new game after the end.
- **Depends on:** 3 and 4. **Can run in parallel with** 6.

### Phase 6: Graphics

Covers how the board looks: glowing balls, nodes that fill up with their color, a glow for main nodes, a spark where balls cancel out, and a short pulse when a node is captured. Reduced motion is respected.

It has two PRs, as one would be too large: first what does not move, e.g. the glow (6a), then sparks and pulses (6b).

- **Files:** `view/board.ts`, possibly `view/effects.ts`, `theme.css`
- **Tests:** mostly looked at in the browser, in three screen sizes, with screenshots in the PR. Also that it runs smoothly with the most balls possible.
- **Depends on:** 4. **Can run in parallel with** 5, which changes other parts of the view.

### Phase 7: Discharge

Covers sending all collected energy as one ball, which is drawn larger the more energy it has. The computer does not use it yet.

- **Files:** `index.html`, `model/game.ts`, `session.ts`, `view/page.ts`, `view/board.ts` and tests
- **Tests:** the ball has all the energy and the node is empty, it breaks through small balls, it can take a node, and nodes without energy or of others cannot discharge.
- **Depends on:** 5 and 6

### Phase 8: Remove the Plan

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
- For now all balls have the same speed, also those of a discharge. Different speeds are only used once there are cannons or similar.
- A node that is sending can hardly collect anything. So a discharge needs a node that was not sending for a while.
- After a discharge, the node sends nothing until you choose a path again.
- There is no draw. A level in which nobody gets ahead goes on until you leave it.
- The HTML of the pages stays in `index.html`, as for Sudoku.

Planned for the next epic, and only prepared by the structure of this one:

- Tapping a single ball.
- Choosing a path by dragging from node to node, also across own nodes. To be decided then: whether each node on the way gets a new direction, or only the energy of the first one takes this route.

Not part of this epic: keyboard and screen reader support on the board, shields, cannons, balls of different speeds, a computer that discharges, more levels, more than two players, difficulty, best times, saving a running game, and sound.

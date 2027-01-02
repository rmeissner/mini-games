# Plan: Time controls in Energy Grid

Component: Energy Grid (`src/games/energy-grid/`)

PR strategy: stacked

---

## Overview

- **Three speeds:** slow (70%), normal (100%) and fast (120%).
- **A pause that shows the board**, so that you can look at it and plan. Moves still need running time.
- **Two icon buttons** at the top right, above the board, instead of the text button "Pause": one to pause, one to play and change the speed.

---

## Architecture Decision

- **The session knows the speed.** It already slows the game down during a drag, so it multiplies both there. The model still moves forward in fixed steps and knows nothing about it, so the rules and the computer are the same at each speed.
- **The speed is saved on the device**, next to the difficulty in `model/storage.ts`.
- **The view only draws the state**, as today. The icons are SVGs in `index.html`, like the shield.

### Alternatives Considered

- **Icons on the board itself, in its corner:** fits on all maps but 3 way, where a main node is in that corner. So they are right above the board, which also needs no room from it.
- **A row of its own for the icons:** works on all maps, but makes the board about 50px lower on every phone.
- **Moves during the pause:** rejected, as unlimited time for each move would make it a different game.

---

## User Flow

1. **Pause button:** a toggle. It pauses the game, and is filled while the game is paused. Another tap continues.
2. **Play button:** goes from slow to normal to fast, and then to slow again. Its icon shows the speed now: one, two or three triangles.
3. **Play button during a pause:** continues at the same speed. Only the next tap changes it.
4. **During a pause,** the board stays visible, but slightly dimmed, so that it is clear that taps do nothing. The selection ends, as today.
5. **A new game** starts with the speed that was used last, also after the app was closed.
6. **After the end,** both icons are disabled. Once the result is closed, "Play again" is below the board, as today.

### Page Layout

Portrait. The time moves below the name of the map:

```
  ‹ Back      The diamond      [ || ] [ >> ]
                 1:23
  .------------------------------------.
  |                                    |
  |               board                |
  |                                    |
  '------------------------------------'
                 (shield)
       [   Upgrade   ] [    Link    ]
```

| Speed | Icon |
| --- | --- |
| slow | `>` |
| normal | `>>` |
| fast | `>>>` |

Phone held sideways: the icons are at the top right, next to the board, with the time below them.

---

## Tech Specs

- `model/speed.ts`: `Speed = 'slow' | 'normal' | 'fast'`, and how fast the game runs at each: 0.7, 1 and 1.2.
- `session.ts`: `state.speed`, and `play()`, which continues a paused game, or else goes to the next speed and saves it.
- **Drag:** still a quarter of the speed, now of the chosen one. Holding a node for a discharge takes the same real time at each speed.
- **The time shown is game time.** So it runs slower on slow, and the shield lasts 5 seconds of game time. All wins count for the best times, no matter the speed.
- **App in the background:** still pauses the game.
- **Screen readers:** the buttons are called "Pause", with its state, and "Speed: normal". During a pause, the second one is called "Continue".
- Both buttons are at least 44px wide and high. The layout has to fit from 320px on, also with the longest name of a map.

### Tests

- Speeds: how much game time passes at each, also during a drag. The computer moves at the same game time.
- The order of the speeds, continuing at the same speed, saving, and invalid saved values.
- Pause: the board is drawn, moves are ignored, and time, shield and effects stand still.
- Buttons: icons, names, and the state after the end.
- In a real browser: 320px, 390px, sideways and desktop, without overflow.

---

## Implementation Phases

Each phase is one PR on top of the previous one.

### Phase 1: Show the board during a pause

Draws the board, dimmed, instead of the word "Paused". Files: `view/board.ts`, `view/page.ts`, `energy-grid.css`, tests.

**Depends on:** nothing

### Phase 2: Speeds in the session

Nothing to see yet. Files: new `model/speed.ts`, `model/storage.ts`, `session.ts`, tests.

**Depends on:** nothing, but is stacked on phase 1, as both change tests of the pause

### Phase 3: The icon buttons

The two icons, the new header, and "Play again" as a button of its own. Files: `index.html`, `view/page.ts`, new `view/time-controls.ts`, `energy-grid.css`, tests.

**Depends on:** phases 1 and 2

### Phase 4: README and removing the plan

Files: `README.md`, this file.

**Depends on:** phase 3

---

## Open Questions and Assumptions

Decided with the user: only looking during a pause, all wins count, play continues at the same speed, and the last speed is remembered.

Assumptions:

- The dimmed board and the filled button are enough to see that the game is paused, without the word "Paused".
- The first game ever starts at normal speed.
- The speed is not shown in the result.

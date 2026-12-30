# Plan: Architecture

Component: entire app, mostly `src/games/sudoku/`.

PR strategy: merge each

---

## Overview

Clean up the structure of the app before more is added to it. Nothing changes for the player.

The game logic is in good shape: it is plain TypeScript without DOM access. The view is not. `view.ts` has grown to 556 lines and handles rendering, input, the timer, saving, best times and hints. Part of the state is only in the page, e.g. whether the hint is open. Colors are hardcoded in the styles, and the router knows the addresses of Sudoku.

1. Theme: all colors become variables, global ones and those of Sudoku.
2. Routes: Sudoku tells the router its pages.
3. Folders: separate the model of Sudoku from its view.
4. Model: shared types get their own file, and the best time rule moves to the game.
5. Views: split `view.ts` by the parts of the page.
6. Session: the state and the actions of the player move out of the view.
7. Time: the timer, saving and best times move into the session.
8. One render: the hint and the result become part of the state, and the page is drawn from it.
9. Remove this plan.

---

## Architecture Decision

### Model, session and view

```
input (taps, keys, address, visibility)
        |
        v
     session  ---- uses ---->  model (game, solver, hint, timer, storage)
        |
        | state has changed
        v
      render  ----------->  board, controls, hint, result, selection page
```

- **Model:** the rules of the game, as today. Knows neither the session nor the page.
- **Session:** holds everything that can change while the app is open, and offers one function for each thing the player can do. It has no DOM access, so it can be tested without a page. After each action it saves the game and reports the change.
- **View:** turns input into calls of the session, and draws the state. It makes no decisions about the game and keeps no state of its own.
- **Dependencies go one way:** view → session → model.
- **One `render`** draws the page from the state. Actions do not need to know which parts of the page they affect.

Two things stay in the view on purpose:

- **Focus.** It is not state, but a reaction to a change, e.g. to the "Close" button when the hint opens.
- **The running time.** An interval updates only the text of the time, as drawing the whole board several times a second would be a waste.

### Theme

- **Colors are CSS variables**, named by their purpose and not by their look: `--color-accent`, not `--yellow`.
- **Two levels:** `src/theme.css` has the colors of the app. `src/games/sudoku/theme.css` has those that only Sudoku needs, e.g. of a clue. Where a color of the game has the same purpose as a global one, the global one is used directly.
- **A theme is a set of values for these variables.** Today's colors are the default on `:root`. A light theme can later be added as `:root[data-theme="light"]` in the same two files, without touching any other style. A toggle then only sets this attribute.
- **A test keeps colors out of all other styles**, so that this stays true.

### Alternatives Considered

- **A UI framework:** would give one render for free, but the app has three pages and the board is simple to draw. It would also mean rewriting everything at once.
- **A state library or a reducer with action objects:** plain functions that change the state do the same here with less code, and are easier to follow.
- **`light-dark()` for the colors:** needs the light colors now, and only supports these two themes.
- **Keeping the flat folder:** fewer moved files, but with the new modules the folder would hold about 30 files, and nothing would show which of them may access the page.

---

## Tech Specs

### Theme variables

| Global                  | Used for                               | Value today |
| ----------------------- | -------------------------------------- | ----------- |
| `--color-background`    | page, empty cells                      | `#1e1b4b`   |
| `--color-surface`       | update prompt, result screen           | `#312e81`   |
| `--color-text`          | text, clues                            | `#eef2ff`   |
| `--color-text-muted`    | back links, notes                      | `#c7d2fe`   |
| `--color-accent`        | buttons                                | `#fbbf24`   |
| `--color-on-accent`     | text on buttons                        | `#1e1b4b`   |
| `--color-accent-text`   | outlined buttons, entered numbers      | `#fbbf24`   |
| `--color-border`        | outer border and boxes, result screen  | `#a5b4fc`   |
| `--color-backdrop`      | behind the result screen               | `rgb(10 8 32 / 70%)` |

| Sudoku                      | Used for                          | Value today |
| --------------------------- | --------------------------------- | ----------- |
| `--sudoku-cell-border`      | lines between cells               | `#4f46e5`   |
| `--sudoku-clue`             | background of a clue              | `#37307a`   |
| `--sudoku-selected`         | background of the selected cell   | `#6d28d9`   |
| `--sudoku-on-selected`      | its outline and notes             | `#fff`      |
| `--sudoku-wrong`            | background of a wrong number      | `#7f1d1d`   |
| `--sudoku-on-wrong`         | a wrong number and its mark       | `#fee2e2`   |
| `--sudoku-conflict`         | line below a number in conflict   | `#fca5a5`   |

`--color-accent-text` has the same value as `--color-accent` today, but a light theme needs a darker one: yellow is fine for a button, but not readable as text on a light background.

`color-scheme` moves to `src/theme.css` too, as it belongs to a theme.

The `theme-color` in `index.html` and the colors of the web app manifest cannot use variables. A test checks that `theme-color` is the same as `--color-background`. A toggle has to update it as well. The manifest only has room for one theme, used while the app starts.

### Folders

```
src/
  main.ts, router.ts, pwa.ts, dom.ts
  style.css, theme.css
  games/sudoku/
    index.ts         setup, the only file used from outside
    session.ts       state and actions
    theme.css
    model/           board, puzzle, solver, hint, generator, worker, game, timer, storage
    view/            page, board, controls, hint, result, selection, sudoku.css
```

Tests stay next to the code they test. `dom.ts` moves up, as every game can use it.

### Routes

`setupSudoku` returns its pages, and `main.ts` passes them to the router:

```ts
interface Page {
  hash: string
  /** The value of data-page in index.html. */
  name: string
  /** Where to go instead while the page has nothing to show. */
  fallback?: { hash: string; needed: () => boolean }
}
```

The HTML of the pages stays in `index.html` for now (see the assumptions).

### Session

```ts
interface State {
  game?: Game
  selected?: number
  noting: boolean
  mistakesShown: boolean
  /** What the hint says, while it is open. */
  hint?: HintContent
  /** The outcome of the final check, while the result screen is open. */
  result?: Outcome
}
```

The session offers `start`, `select`, `enter`, `erase`, `toggleNoting`, `undo`, `showHint`, `closeHint`, `showMistakes`, `undoMistakes`, `closeResult` and `setActive` (whether the player has the game in front of them, which decides if the time runs).

The names may change while implementing, the separation should not.

### Tests

- **The tests of the page (`view.test.ts`) are the safety net.** They work with the page like a player does. Apart from import paths and a changed setup, no phase changes what they expect.
- **The theme** must not change how the app looks: screenshots before and after have to be identical.
- **The session** gets its own tests without a page. They cover what is hard to see through the page, e.g. when the time runs and what is saved.
- Saved games keep their format, so a game in progress survives every update.

---

## Implementation Phases

Phases 1 and 2 can run in parallel. The others build on each other and change the same files, so they run one after another.

### Phase 1: Theme

**Depends on:** nothing. **Can run in parallel** with phase 2.

Add both theme files, use the variables in all styles, and add the test that no other style contains a color. Add the rule to `AGENTS.md`.

Files: `src/theme.css`, `src/theme.test.ts`, `src/style.css`, `src/games/sudoku/theme.css`, `src/games/sudoku/sudoku.css`, imports, `AGENTS.md`.

### Phase 2: Routes

**Depends on:** nothing. **Can run in parallel** with phase 1.

The router gets its pages from the games and no longer knows any address of Sudoku. In Sudoku, each address is written down once.

Files: `src/router.ts`, `src/router.test.ts`, `src/main.ts`, `src/games/sudoku/view.ts`.

### Phase 3: Folders

**Depends on:** 1, 2.

Only move files and adapt imports, no other changes. More than 10 files, but they are pure moves. Add the folders and the direction of dependencies to `AGENTS.md`.

### Phase 4: Model

**Depends on:** 3.

- Move `Difficulty`, `Puzzle` and `isDifficulty` from the generator to `puzzle.ts`, as the whole game uses them.
- Give the two types called `Step` different names: a `Change` that can be undone, and a `Deduction` of the solver.
- Move the rule that a game with help sets no best time from the view to `game.ts`, with a test.

### Phase 5: Views

**Depends on:** 4.

Split `view.ts` without changing how it works: the board, the hint and the selection page (best times, "Continue" and the loading state) get their own files. The input and the timer stay for now.

### Phase 6: Session

**Depends on:** 5.

Add `session.ts` with the state and the actions on the board: select, enter, erase, notes, undo, and showing and undoing mistakes. The view calls these instead of changing the game. Tests for the session.

### Phase 7: Time

**Depends on:** 6.

Move the timer, saving and best times into the session. The view only tells it whether the game is in front of the player, and shows the time. Tests with a controlled clock.

### Phase 8: One render

**Depends on:** 7.

The hint and the result screen become part of the state. One `render` draws everything, and no code reads from the page whether something is open.

### Phase 9: Remove the plan

**Depends on:** all.

Check that every phase is complete and that `AGENTS.md` describes the result, then delete this file.

---

## Open Questions and Assumptions

- **No toggle and no light theme yet.** This epic only prepares for them.
- **The HTML of Sudoku stays in `index.html`.** With a second game it should be decided whether each game brings its own HTML. Until then, moving it would only be a guess.
- **No shared code for games beyond the router, the theme and `dom.ts`.** What else games have in common, e.g. the timer, shows with the second one.
- **Phases 6 to 8 may turn out larger than 300 lines**, as they move code between files. If so, they are split further.

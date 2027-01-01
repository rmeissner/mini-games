# Plan: Difficulties and maps for Energy Grid

Component: Energy Grid (`src/games/energy-grid/`)

PR strategy: stacked

---

## Overview

Energy Grid gets four difficulties and five maps, which can be combined freely. There are no levels to unlock.

- **Difficulties:** Easy, Normal, Hard and Extreme. The computer never gets extra energy, it only plays better or worse.
- **Maps:** Intro, The diamond (today's map), The switch, 3 way and Generated.
- **No stuck computer:** today, the computer stops attacking when your towers are much stronger. This is fixed first, for all difficulties.
- **Best times:** the fastest win is kept for each map and difficulty.

The work is in three parts: the computer (phases 1–2), the start page (phases 3–5), and the maps (phases 6–10).

---

## Architecture Decision

- **A difficulty is data.** The computer stays one set of rules. A `Strategy` says how it plays: how often it moves, up to which level its towers save, and whether it uses routes. `moveComputer` gets it as a parameter.
- **A map is data, or a function that makes that data.** `Level` becomes `GameMap`. The rules, the computer and the drawing already work with any nodes and paths, so most maps are only new data.
- **The game decides which paths are open.** Only The switch closes paths. `hasPath` stays the one place that everything asks, so the computer, dragging and links follow without changes.
- **Randomness comes from outside.** The switch and Generated need it. `random` is a parameter, so that tests can repeat a game.

### Alternatives Considered

- **More energy for a harder computer:** simple, but it feels unfair, and what you learn against Normal would no longer be true.
- **Easy makes random mistakes:** looks odd, and the same situation would not give the same moves anymore. Moving less often and without routes is enough.
- **A separate computer for each difficulty:** four sets of rules to keep in balance.

---

## User Flow

1. Energy Grid opens with the difficulty and map of last time.
2. You pick a difficulty, and tap a map to start.
3. After a win, the result shows your time, and your best time for this map and difficulty.
4. "Play again" starts the same map again. "Back" leads to the choice.

### Page Layout

```
‹ Mini Games
Energy Grid

Difficulty
[ Easy ] [*Normal*] [ Hard ] [ Extreme ]

Map
[ Intro                  Best 1:05 ]
[ The diamond            Best 2:42 ]
[ The switch                       ]
[ 3 way                            ]
[ Generated                        ]
```

The best times are those of the chosen difficulty. On narrow phones, the difficulties are in two rows.

---

## Tech Specs

### The computer

| Difficulty | Moves every | Main tower saves until | Other towers save until | Routes |
| --- | --- | --- | --- | --- |
| Easy | 4 s | level 2 | level 2 | no |
| Normal | 2 s | level 2 | level 2 | yes |
| Hard | 2 s | level 2 | level 3 | yes |
| Extreme | 1 s | level 2 | level 3 | yes |

On all difficulties:

- A full tower is upgraded, even beyond the level that it saves for.
- A tower does not send to an own tower that is full.

I tested this with a changed copy of the computer. Both sides missed a fifth of their moves, so that the games differ. On The diamond:

| Games | Won by the first |
| --- | --- |
| Normal against today's computer | 74 of 100 |
| Easy against Normal | 2 of 60 |
| Hard against Normal | 46 of 60 |
| Extreme against Normal | 59 of 60 |
| Extreme against Hard | 93 of 100 |

- Easy still beats a player who does nothing, after about 1 minute.
- On a rebuild of the board where the computer was stuck, Normal now wins after about 3 minutes against a player who does nothing. Today's computer takes nothing in 10 minutes.

### Is the computer ready for other maps?

Yes. Its rules only look at nodes, paths and owners, never at a certain map. I let it play on eight trial maps, and on prototypes of Intro, 3 way and Generated (30 random ones):

- It beat a player who does nothing in every game.
- With three players, each one won some games: 14, 7 and 9 of 30.
- On narrow trial maps, Normal against itself sometimes had no winner after 10 minutes. Extreme won there against Normal in 35 of 36 games.
- On a trial map where the two main towers are next to each other, Extreme was no better than Normal. None of the planned maps has that, and Generated must not make such maps.

Not tested yet: paths that close, as The switch needs new rules for this. Phase 7 does that.

### Maps

- **Intro:** you have more neutral towers close to you than the computer, so you grow faster.
- **The diamond:** today's map, unchanged.
- **The switch:** the center has two paths towards each side.
  - While it is neutral, all four are open. When it is captured, one random path on each side closes. Each new capture picks again.
  - Balls that are already on a closing path still arrive. Towers that send into it stop. A ball whose route goes on over a closed path ends at the switch.
  - Closed paths stay visible, but faint and dashed.
- **3 way:** you against two computers with the same difficulty, who also fight each other. The map looks the same from each of the three main towers.
  - If your main tower falls, you have lost, even while the computers could go on.
  - If a computer loses its main tower, its other towers become neutral and keep their energy.
  - The second computer gets its own color and its own mark, so that they can be told apart without colors.
- **Generated:** two mirrored halves with a main tower and 2–4 towers each, connected by 1–3 towers in the middle.
  - The main towers are never next to each other. All towers can be reached, and no path runs over another tower or crosses another path.
  - Opening it makes a new map. "Play again" repeats the same one.

### Storage

`model/storage.ts`, like for Sudoku: the last map and difficulty, and the best times by map and difficulty. Loaded data is checked. A running game is still not saved.

### Tests

- Each difficulty beats a player who does nothing, on each map.
- The stuck board: the computer takes a tower.
- Each map: mirrored where it should be, all towers reachable, one main tower for each player.
- Generated: the same checks for many random maps.

---

## Implementation Phases

Each phase is one PR on top of the previous one, and depends on it. So no phases run in parallel.

### Phase 1: The computer does not get stuck

Full towers upgrade, and nothing is sent to full towers. Files: `model/computer.ts` and its test.

**Depends on:** nothing

### Phase 2: Strategies of the computer

`Strategy`, the four difficulties, and the time between moves in the session. The game still plays Normal. Files: `model/computer.ts`, new `model/difficulty.ts`, `session.ts`, tests.

**Depends on:** phase 1

### Phase 3: Call levels maps

Only names, no change in behavior: `Level` → `GameMap`, `model/level.ts` → `model/map.ts`, "Level 1" → "The diamond". The level of a tower keeps its name. This touches more than 10 files, but only with renames.

**Depends on:** phase 2

### Phase 4: Choose the difficulty

The start page with the difficulties and the list of maps, which has one entry for now. Remembers the choice. Files: `index.html`, `view/page.ts`, `view/energy-grid.css`, new `view/choice.ts` and `model/storage.ts`, tests.

**Depends on:** phase 3

### Phase 5: Best times

In the result and on the start page. Files: `model/storage.ts`, `view/result.ts`, `view/choice.ts`, `session.ts`, tests.

**Depends on:** phase 4

### Phase 6: Intro

The second map, and opening the map that was tapped. Files: `model/map.ts`, `view/page.ts`, tests.

**Depends on:** phase 5

### Phase 7: The switch

Closing paths in the rules, the map, and how closed paths look. Includes the check that the computer handles them. If this gets too large, the rules and the drawing become two PRs. Files: `model/game.ts`, `model/map.ts`, `view/draw-path.ts`, tests.

**Depends on:** phase 6

### Phase 8: 3 way

The rules for three players, the second computer in the session, its color and mark, and the map. If this gets too large, the rules and the map become two PRs. Files: `model/game.ts`, `model/map.ts`, `session.ts`, `theme.css`, `view/pen.ts`, `view/draw-node.ts`, tests.

**Depends on:** phase 7

### Phase 9: Generated

New `model/map-generator.ts` and its entry on the start page.

**Depends on:** phase 8

### Phase 10: Balance and removing the plan

Simulated games for all difficulties on all maps, and changes of values if needed. Updates the README and removes this file. Goals:

- Each difficulty beats a player who does nothing, on every map.
- Each difficulty wins at least 70% against the one below it, on every map for two players but Intro, where the sides are not equal.

**Depends on:** phase 9

---

## Open Questions and Assumptions

- **Extreme may be very hard.** It can only be judged by playing. If it is too much, moving every 1.5 seconds is the value to change.
- **3 way is harder than the other maps** on the same difficulty, as there are two opponents. This is accepted.
- **Best times on Generated** compare different maps. They are kept anyway, as one time for each difficulty.
- **The switch keeps its type.** When you upgrade it, you can choose the same types as for the center today.
- Old bookmarks of Level 1 lead to the start page of the app.

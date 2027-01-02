# Plan: Survival Mode

Component: Energy Grid (`src/games/energy-grid`) and its pages in `index.html`

PR strategy: stacked

---

## Overview

A second way to play Energy Grid, without a computer: waves of energy come in from the edge of the board and never end. The goal is to survive as many waves as possible. Every run is lost at some point.

- **A run:** you start with the main node in the middle of a hexagon of 19 nodes, capture the others, and upgrade them without a level cap.
- **Waves:** they start outside of the board, at first at one border node, later at more and more of them, and with stronger kinds of energy.
- **Power-ups:** energy of the waves that is destroyed gets collected. Between the runs, it buys power-ups, which are permanent. They only count in Survival Mode.

The maps against the computer stay as they are, and get the heading "Arena".

---

## Rules

### The grid

```
        o   o   o
      o   o   o   o
    o   o   M   o   o
      o   o   o   o
        o   o   o
```

- Rows of 3, 4, 5, 4 and 3 nodes, each connected to all nodes around it. `M` is your main node.
- The 18 other nodes are neutral at the start, and like the outer nodes of the arena: capacity 10, production 1, 5 energy. They can become the same types, for the same costs.
- Each of the 12 border nodes has one external connection, a short line that leads off the board. The waves come in there. You cannot send along it.

### Waves

- **Timer:** a new wave starts every 12 seconds, also if the last one is still on the board. The first one starts right away. A countdown shows the time left, and the external connections of the next wave light up before.
- **Way:** the energy flies from node to node to your main node, on a shortest way. Where there are two, one is chosen by chance.
- **On the paths,** it cancels out your balls, as in the arena.
- **At a node,** it uses up the energy there first, where armor, the shield type and your shield count as in the arena. If some of it is left, the node gets neutral and loses its levels and its type, and **the rest flies on** towards your main node. The waves never own a node.
- **At a neutral node,** it uses up only energy that is yours, e.g. while you capture the node, and then flies on. The energy that the node has at the start is ignored.
- **The end:** you lose once your main node is overwhelmed.

Each wave is stronger than the last one by a fixed factor. Four things change with its number:

| | At first | Later |
| --- | --- | --- |
| Border nodes | 1 | one more every few waves, up to all 12 |
| Simple energy | balls with a charge of 1, at the ordinary speed | stays part of the waves |
| Energy bundles | none | balls with a higher charge, at the ordinary speed, as towers with a higher level or links send them |
| Discharges | none | fast balls, as from a cannon: 3 times the ordinary speed |
| Discharge bundles | none | fast balls with a higher charge |

The charge of both bundles gets higher from wave to wave. A wave has a limited number of balls. Above it, the balls get stronger instead of more, so that the board stays readable and fast.

### Why you lose at some point

Energy, production and sending of a node grow evenly with its level, and links multiply two of these. Waves grow by a factor, which beats all of this after some time, however many power-ups there are.

**Armor is the exception.** Each level takes 20% off the damage that is left, so its effect grows by a factor too. That is fine up to level 5, but a defense node of level 40 would hold off 2.4 million energy. So in Survival Mode, armor grows as today up to level 5, and above that by the same amount with each level: a node of level 40 then holds off about 6000.

For the same reason, your shield can never last as long as it takes to be ready again: even with all power-ups, it protects for at most a third of the time.

### Power-ups

Bought between the runs, in the store. Each can be bought many times, and gets more expensive by a factor each time. First values, to be tuned in phase 7:

| Group | Power-up | Each time |
| --- | --- | --- |
| All towers | Capacity | +10% |
| | Production | +10% |
| | Sending | +10% |
| | Energy kept after a capture | +5 points, up to 100% |
| | Cost of an upgrade | -5%, up to 10 times |
| Defense | Armor per level | +10% |
| Cannon | Speed of discharges | +20%, up to 5 times |
| Shield | Blocks and weakens as if it had more levels | +1 level |
| Link | Boost for the neighbor | +10% |
| Main node | Your shield lasts longer | +1 second, up to 10 times |
| | Your shield is ready sooner | -3 seconds, up to 5 times |
| | Your shield needs a lower level | -1, up to 4 times |

"All towers" includes the main node.

Collected is all energy of the waves that is destroyed: by your balls, at nodes, and by your shield. It is saved with each new wave and at the end of a run, so leaving or closing the app costs at most the last wave. A run itself is not saved, as in the arena.

---

## User Flow

### Start page of Energy Grid

```
  +------------------------------------+
  | <-   Energy Grid                   |
  +------------------------------------+
  |  [ Survival Mode    Best: wave 12 ]|
  |  [ Power-ups                  340 ]|
  |                                    |
  |              Arena                 |
  |  [Easy] [Normal] [Hard] [Extreme]  |
  |  [ Intro                ]          |
  |  [ The diamond          ]          |
```

### A run

```
  <-        Survival Mode      [||] [>>]
             Wave 7 · 0:12
   +340
              (board)

          [Shield]
   [Upgrade]           [Link]
```

- The line below the title shows the wave and the time until the next one, instead of the time played.
- The energy collected in this run is in a corner of the board, which the hexagon leaves free.
- Sending, upgrades, links, the shield, pause and speed work as in the arena.
- The result shows the waves survived, the best result and the collected energy, with the buttons "Play again", "Power-ups" and "Back".

### The store

```
  +------------------------------------+
  | <-   Power-ups                340  |
  +------------------------------------+
  |  All towers                        |
  |  [ Capacity            +10%    50 ]|
  |    Level 3: +30% -> +40%           |
  |  ...                               |
```

- One button for each power-up, with its effect now and after buying it, and its price. Disabled if it is too expensive or at its limit.
- "Reset power-ups" at the end of the list takes all of them back and returns the energy that they cost.

---

## Architecture Decision

- **The game stays one class.** Nodes, balls, links and the shield follow the same rules in both modes. What is new is who attacks: `Game` gets optional waves, next to its players. The waves are a `Player` of their own, so that balls meet and cancel out as today, but without a main node.
- **The session does not know the modes.** Today it knows the computers, the difficulty and the best times. This moves into a small object for the mode: how to make the game, what happens as time passes, and what to record at the end. There is one for the arena and one for Survival Mode.
- **Spawn points are places, not nodes.** They have a position for drawing and as the start of a ball, but are in no list that a move could use.
- **Power-ups change the values, not the rules.** Node types are data already (`NodeType`), so power-ups make changed copies of them for a run. The values of the shield become data in the same way. So nothing of this can reach the arena.
- **What a wave contains** is a function of its number and random numbers, without any state, so that it is easy to test and to tune.

### Alternatives Considered

- **Waves as a computer player with main nodes outside of the board:** they would own nodes and produce, and could be attacked. Both are not wanted.
- **A separate game class for Survival Mode:** would copy most of the rules, and later changes would be needed twice.
- **A limit for levels of armor only:** simpler, but "no level cap" would then be wrong for defense nodes.
- **Power-ups during a run,** or both: decided against for this version.

---

## Tech Specs

- **New files in `model/`:** `waves.ts` (what a wave contains), `survival-map.ts` (the grid), `power-ups.ts` (effects and prices).
- **Addresses:** `#energy-grid/survival` and `#energy-grid/power-ups`.
- **Saved on the device:** the best wave, the collected energy and the number of each power-up. Checked when loaded, as with the best times: anything invalid counts as 0.
- **Levels on the board:** up to 5 dots, as today. Above that, the level as a number.
- **Large numbers** are shortened, e.g. 12.3k.
- **Small screens:** the external connections need room, so nodes are about 50px apart on a screen of 320px. That is enough to tap them, as the nearest one is taken.
- **Speed:** there can be far more balls than in the arena, and today each pair is compared in each step. So only balls on the same path are to be compared. Measured with a late wave in phase 7, at a slowed-down CPU.

### Tests

- Waves: the same number and random numbers give the same wave, each kind starts at its wave, and the energy grows by the factor.
- Nodes: the rest flies on, the waves never own a node, neutral nodes, and armor above level 5. The arena keeps its values.
- Power-ups: each effect, its limit and its price, invalid saved data, and that the arena does not change.
- Session and pages: countdown, end of a run, the best wave, collected energy after leaving, and buying.
- Simulated runs: a simple player loses at some point, also with very many power-ups.

---

## Implementation Phases

Each phase is one PR on top of the previous one. The stack starts with the PR of this plan.

### Phase 1: The arena gets its own file

Only moves code: computers, difficulty and best times go from `session.ts` into an object for the mode. Files: `session.ts`, new `arena.ts`, tests.

**Depends on:** the plan

### Phase 2: The rules of the waves

The grid with its spawn points, energy that flies on after it overwhelmed a node, collecting, losing, and armor without a level cap. Files: `model/game.ts`, `model/node.ts`, `model/ball.ts`, new `model/survival-map.ts`, tests.

**Depends on:** phase 1

### Phase 3: What the waves contain

Files: new `model/waves.ts`, new `survival.ts` with the mode for the session, tests.

**Depends on:** phase 2

### Phase 4: Survival Mode on the page

After this phase, it can be played. The button on the start page, the header, the external connections, levels above 5, the result and the best wave. Files: `index.html`, `view/`, `model/storage.ts`, tests.

**Depends on:** phase 3

### Phase 5: Power-ups

Effects, prices, and saving them and the collected energy. Files: new `model/power-ups.ts`, `model/shield.ts`, `model/storage.ts`, `survival.ts`, tests.

**Depends on:** phase 4

### Phase 6: The store

Files: `index.html`, new `view/store.ts`, `view/result.ts`, styles, tests.

**Depends on:** phase 5

### Phase 7: Balance and speed

Simulated runs with a simple player, and the values of waves, prices and power-ups tuned by them. Goals:

- Only the waves and the prices change, not the towers.
- A first run without power-ups lasts about 4 to 6 minutes, and buys at least one power-up.
- Each of the next runs gets a bit further.
- Every run is lost, also with very many power-ups.
- 60 frames per second in late waves, on a CPU slowed down by 4 times.

Files: the values in `model/`, and `model/ball.ts` for the speed.

**Depends on:** phase 6

### Phase 8: README and removing the plan

Files: `README.md`, `AGENTS.md`, this file.

**Depends on:** phase 7

No phase can run in parallel, as most of them change the same files.

---

## Open Questions and Assumptions

Decided with the user: power-ups are permanent, an overwhelmed tower gets neutral and the rest flies on, you start with only the main node, and waves come on a timer. A bundle is one ball with a higher charge, and a discharge is a fast ball, as from a cannon.

Assumptions:

- A discharge that is not a bundle has a charge of 1, like simple energy. So at first only its speed is new.
- All 18 nodes around the main node are equal. There are no center nodes.
- Collected energy counts one to one.
- There is no difficulty to choose, as the waves get harder anyway.
- Energy that flies past a node keeps its speed.

Left for later epics: larger grids, new kinds of energy, more abilities, and power-ups during a run.

# Plan: Energy Grid, Balance and Tower Upgrades

Component: `src/games/energy-grid/`, plus one button in `index.html`.

PR strategy: stacked

---

## Overview

Two changes to Energy Grid: a discharge can no longer capture one tower after the other, and a full tower can be upgraded, up to level 5. The computer learns to use both, so that Level 1 becomes a real opponent.

1. Node types: the values of a tower belong to its type, without any change to the game.
2. Capturing: a captured tower keeps only half of its energy.
3. Upgrade rules: level, and what it changes.
4. Upgrade on the board: the button, and how a level looks.
5. The computer discharges.
6. The computer upgrades, and the values are tuned.
7. Remove this plan.

A tower is called "node" in the code, as before.

---

## Changed Rules

- **Capturing:** a tower that is captured keeps **50%** of its capacity. What a big ball has left over is lost, as today. So an outer tower (10) starts with 5, which is not enough to capture the next empty one.
- **Upgrading:** a tower of your own that is **full** can be upgraded, up to **level 5**. This also goes for main towers. It uses up **all its energy**, so the tower is easy to attack until it has collected again. Its flow does not change.
- **Each level** changes three things:
  - **Capacity:** the base capacity times the level.
  - **Output:** 20% of the base more for each level, both for what the tower produces and for what it can send.
  - **Damage:** each level takes 10% off the damage that is left, so the tower can never be safe from all of it. Level 1 takes the full damage, as today.
- **Losing a tower:** as soon as it is neutral, it is back at level 1. What is left of the attack then charges it as a level 1 tower.

| Level | Capacity | Production and sending | Damage taken |
|---|---|---|---|
| 1 | × 1 | × 1.0 | 100% |
| 2 | × 2 | × 1.2 | 90% |
| 3 | × 3 | × 1.4 | 81% |
| 4 | × 4 | × 1.6 | 72.9% |
| 5 | × 5 | × 1.8 | 65.6% |

Example: an outer tower of level 3 holds up to 30. An attack of 10 takes 8.1 from it, so it needs more than 37 to empty it when it is full.

---

## Architecture Decision

**All values belong to the type of a node.** Today, a node has its own capacity and production, but how much it can send is the same for all. A new `NodeType` holds everything that can differ between towers, and a node only refers to its type:

```ts
interface NodeType {
  /** At level 1. */
  readonly capacity: number
  /** Energy per second, at level 1. */
  readonly production: number
  /** The most energy per second that it can send, at level 1. */
  readonly sending: number
  /** The share of the capacity that it keeps when it is captured. */
  readonly kept: number
  readonly maxLevel: number
  /** The share of the base production and sending that each level adds. */
  readonly boost: number
  /** The share of the damage that each level takes off. */
  readonly armor: number
}
```

So a later type, e.g. a tower with strong armor and little output, is a new object and needs no new code. Level 1 has the types main, outer and center, which for now only differ in capacity and production. Values are added to `NodeType` in the phase that first uses them.

- **The level is state of the node.** `EnergyNode` calculates `capacity`, `production` and the rest from its type and level, so everything that reads them (the computer, the view) stays correct. `upgrade()` is a method of the node, and `Game.upgrade(player, node)` checks the move, as for the discharge.
- **A stronger stream means stronger balls, not more of them.** A tower still gives off 2 balls per second, and the energy of each grows with the level (1.2 at level 2, 1.8 at level 5). So there is no more to draw than today. Balls of any energy are already supported.
- **The damage is calculated in the node that is hit**, where its energy is used up. Balls and paths do not know about it.
- **The computer keeps playing by the same rules as you**, through `setFlow`, `discharge` and `upgrade`.

### Alternatives Considered

- **Keep nothing when captured (100% used up):** in a quick simulation with simple scripted players, nearly every game was still open after 10 minutes, as each captured tower was lost again at once.
- **Subclasses for types of towers:** only needed once a type behaves differently, not just with other numbers. The types can still become classes then.
- **More balls for a stronger stream:** up to 80% more to draw, and uneven gaps between them, as the game moves in fixed steps.

---

## User Flow

1. A tower that can be upgraded shows a small arrow up, so that you notice it without selecting it.
2. Select the tower. "Upgrade" can now be tapped. For all other towers it is disabled.
3. Tap it. The tower is upgraded at once, pulses, and is empty. The selection ends, as after sending.
4. From level 2 on, a tower shows its level as dots below its number.

A tower that sends all it produces never gets full. So you have to stop its flow first, or send it energy from others. That is the decision: attack now, or get stronger.

### Page Layout

```
+---------------------------+
| ‹ Back   Level 1    0:42  |
|                           |
|           ...             |
|         (  24  )          |   level 3, as it has three dots
|         ( •••  )          |
|           ...             |
|                           |
| [Discharge][Upgrade][Pause]|
+---------------------------+
```

The three buttons must fit next to each other at a width of 320px, each at least 44px high.

---

## Tech Specs

**How to test the balance:** the rules are numbers, so unit tests cover them exactly. Whether the game is fun needs playing, but scripted players that play many games against each other show the direction. I run these outside of the repo, and report the results in the PR of phase 6. The goals:

| Goal | Today |
|---|---|
| Against a player who does nothing, the computer still wins in about a minute | 56 seconds |
| A player who only discharges no longer wins every game | 125 of 125 won |
| A player who also upgrades beats one who does not in most games | – |
| At most 1 in 10 games between equal players is still open after 10 minutes | – |

The last goal is the hardest. In a first quick simulation with half kept, players who upgrade eagerly finished 34 of 40 games, with a median of about 90 seconds. Players who rarely upgrade mostly got stuck.

---

## Implementation Phases

Each phase builds on the one before, so they run one after another and **none can run in parallel**.

### Phase 1: Node Types

Adds `NodeType` with capacity, production and sending, and gives each node of Level 1 its type. The game plays exactly as before.

- **Files:** `model/level.ts`, `model/node.ts`, and the tests that build nodes
- **Tests:** two types with different sending send differently. The existing tests keep passing with the same results.
- **Depends on:** nothing

### Phase 2: Capturing

A captured tower keeps the share that its type says.

- **Files:** `model/node.ts`, `model/level.ts` and their tests
- **Tests:** the energy after a capture by small balls and by a big one, for a neutral tower and for one of the other player, and that a discharge cannot go on to the next empty tower of the same type.
- **Depends on:** 1

### Phase 3: Upgrade Rules

Adds the level, `upgrade`, and what a level changes. Nothing uses it yet.

- **Files:** `model/node.ts`, `model/game.ts`, `model/level.ts` and tests
- **Tests:** each value at each level, only full towers of your own can be upgraded and not beyond level 5, the damage at a high level, and back to level 1 after a loss, also if a single ball empties and captures it.
- **Depends on:** 2

### Phase 4: Upgrade on the Board

Covers the button, the dots, the arrow and the pulse.

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/draw-node.ts`, `view/effects.ts`, `view/energy-grid.css` and tests
- **Tests:** when the button is enabled, upgrading ends the selection, and nothing happens while paused or after the end. The canvas is checked in the browser in three screen sizes, with screenshots in the PR.
- **Depends on:** 3

### Phase 5: The Computer Discharges

The computer discharges when that takes a tower next to it, and leaves enough time to recover. What it needs to take a tower now includes the armor.

- **Files:** `model/computer.ts` and its tests
- **Tests:** discharges if it is enough to take the target, including its armor, and not if it is too little or the own tower is under attack.
- **Depends on:** 4

### Phase 6: The Computer Upgrades

The computer decides when to collect for an upgrade instead of attacking. Then the values are tuned towards the goals above.

- **Files:** `model/computer.ts`, `model/level.ts` and tests
- **Tests:** upgrades a full tower that is not under attack, does not upgrade while attacked, still wins against a player who does nothing, and the same situation gives the same moves.
- **Depends on:** 5

### Phase 7: Remove the Plan

Check that every phase is done, update `README.md` and `AGENTS.md` if needed, and remove this file.

- **Depends on:** all others

---

## Open Questions and Assumptions

Decided: half of the energy is kept after a capture, an upgrade uses up all energy, more output means both producing and sending, all of these are values of the type, and the computer discharges and upgrades.

Assumptions, please object if one is wrong:

- The 20% are always 20% of the base, so level 5 has 180%, and not 20% on top of the level before (207%).
- Level 1 takes the full damage. Counting it as the first 10% would also change the towers as they are now.
- Main towers can be upgraded too. At level 5 they hold 150, which makes them hard to take. If games take too long because of that, phase 6 lowers their highest level.
- An upgrade happens at once and cannot be undone.
- Armor only counts against the other player's energy. Energy in a neutral tower has no armor, as it is always level 1.
- The values above are first values. Phase 6 may change them if the goals are not reached, and its PR says which and why.
- After phase 2, 3 and 4 the game is not balanced yet, as the computer only learns the new moves in phases 5 and 6.

Not part of this epic: new types of towers, a choice between different upgrades, tapping balls, paths across several own towers, shields, cannons, and more levels to play.

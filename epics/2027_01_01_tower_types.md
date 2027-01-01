# Plan: Energy Grid Tower Types

Component: `src/games/energy-grid/`, plus a pop-up and one button in `index.html`.

PR strategy: stacked

---

## Overview

When you upgrade a tower from level 1 to level 2, you choose what it becomes: a **defense**, **shield**, **link** or **cannon** tower. The game pauses for this and shows a pop-up. Main towers have no choice, and later upgrades keep the type. The computer uses the new types too.

The steps: choosing a type in the rules, with the cannon as the first new one → the pop-up → the shield → the link → the link on the board → the computer and the balance → remove this plan.

A tower is called "node" in the code, as before.

---

## The Types

| Type | Production and sending | Armor | Special |
|---|---|---|---|
| Defense | as today | 20% per level, as today | – |
| Cannon | as today | none | Its discharge flies 3 times as fast. |
| Shield | produces nothing, sends as today | none | Blocks weak balls of others, and takes their energy. |
| Link | as today | none | Makes a tower of yours next to it stronger. |

Capacity, cost and the 5 levels are the same for all. Every tower starts at level 1 without a special type, and is back to that when it is lost.

**Shield**

- A shield of level 2 blocks each ball of others with a charge of up to 2, level 3 up to 3, and so on. An ordinary ball has the charge of the level of its tower, so a shield stops the streams of towers up to its own level.
- A blocked ball charges the shield with its energy, up to its capacity.
- A stronger ball, e.g. a discharge, is weakened: to half at level 2, a third at level 3, and so on.
- Your own balls always charge it. As it produces nothing, this is the only other way to fill it, e.g. for an upgrade.

**Link**

- It strengthens one tower of yours that is next to it. A link of level 2 doubles capacity, production, sending and protection, level 3 triples them, and so on. "Protection" means that the damage is divided by the same factor.
- The link comes on top of its flow: it keeps producing and can still send, also to another tower.
- Several links on the same tower add up: two of level 2 make it 3 times as strong, not 4 times.
- A link tower cannot be linked itself, so there are no chains or loops. A main tower can be.
- The link ends when one of the two towers is lost. Energy above the smaller capacity is lost too.
- A link does not raise what a shield blocks.

---

## Architecture Decision

**A type stays plain data, and a node can now change it.** `NodeType` gets the values that the new types need, and the types it can become:

```ts
interface NodeType {
  // … as today
  readonly kind: NodeKind // 'basic' | 'defense' | 'cannon' | 'shield' | 'link', for the view
  /** How many times as fast as an ordinary ball a discharge flies. */
  readonly dischargeSpeed: number
  /** Whether it blocks balls of others with a charge of up to its level. */
  readonly shield: boolean
  /** Whether it can make a node next to it stronger. */
  readonly link: boolean
  /** What it can become with the first upgrade. Empty if it stays as it is. */
  readonly choices: readonly NodeType[]
}
```

- **The choices are made from the base type**, as outer and center towers have different values: `choicesOf(base)` in `level.ts` returns the four types with the capacity and production of the base.
- **The type moves into the state of the node**, next to the level, and is set back with it. `upgrade(choice)` checks that the choice is one of `type.choices`.
- **The rules ask for values, not for the kind**, e.g. `type.shield`, so another type with a shield needs no new rule. Only the view uses `kind`, for the sign and the name.
- **The shield is checked in the node**, for each ball on its own, before balls that arrive together are added up. Else ten small balls would count as a big one.
- **The link is kept in the link tower** (`linkedTo`, like `flow`). In each step, the game first tells each node how strong its links make it, as a node does not know its neighbors. The node uses this factor for its capacity, output and damage.
- **Balls already have their own speed**, so the cannon only sets it.

### Alternatives Considered

- **Subclasses for the types:** a tower changes its type during the game, which an object cannot do with its class. Three values are also less code than three classes.
- **Shield exactly as in the first idea** (level 2 blocks charge 1, blocked balls vanish): nearly always lost in the simulation, as most towers are soon at level 2.
- **Link that only links:** also nearly always lost, and a tower that cannot send blocks the way in Level 1.
- **Generator tower** with more production and no armor: won 21 of 24 games with only 25% more. Production decides most in this level, so this needs a real weakness first.

---

## User Flow

1. A full tower of level 1 shows the arrow, as today. Select it and tap "Upgrade".
2. The game pauses, and a pop-up shows the four types, each with its sign, name and one short sentence.
3. Tap a type. The tower is upgraded, the pop-up closes, and the game goes on.
4. "Cancel", the back gesture or Escape close the pop-up without an upgrade, and the game goes on too.

For a main tower, and from level 2 on, "Upgrade" works at once, as today.

**Linking:** select a link tower. A "Link" button appears. Tap it, and then a tower of yours next to it. Doing the same again ends the link. A line with its own look shows the link on the path, next to the flow.

### Page Layout

```
+-----------------------------+
|  Choose a type              |
|                             |
|  [ ⛨ Defense              ] |
|  [    Takes less damage   ] |
|  [ ➤ Cannon               ] |
|  [    Fast discharges     ] |
|  [ ◯ Shield               ] |
|  [    Blocks weak balls,  ] |
|  [    produces nothing    ] |
|  [ ∞ Link                 ] |
|  [    Boosts a neighbor   ] |
|                             |
|  [ Cancel                 ] |
+-----------------------------+
```

The signs are drawn, not emoji, and the same ones show in the tower on the board. The pop-up must fit at 320x568 and in landscape, there with two columns, and each button is at least 44px high. With "Link" there are four buttons below the board, which must fit at 320px as well.

---

## Tech Specs

**Balance check.** Two scripted players play Level 1 against each other and miss 20% of their moves. Each number is the games won out of 24, so about 12 is fair, and a difference of 3 or 4 can be chance. The first column is against the computer of today, which upgrades each tower once.

| Type | Used for | Wins against the computer | Wins against defense up to level 3 |
|---|---|---|---|
| Defense, level 2 | all | 12 | 11 |
| Defense, level 3 | all | 13 | 11 |
| Cannon, level 2 | towers next to the main tower | 13 | 8 |
| Cannon, level 3 | middle row | 16 | 13 |
| Link, level 2 | towers next to the main tower | 15 | 6 |
| Link, level 2 | middle row | 13 | 11 |
| Link, level 3 | one tower next to the main tower | 6 | 13 |
| Shield, level 2 | center | 10 | 3 |
| Shield, level 2 | middle row | 4 | 0 |
| Shield, level 3 | middle row | 13 | 0 |

- **Cannon and link are fair** compared to the defense tower.
- **The shield is still the weakest**, above all against players who discharge. It is best as a single tower, not as a whole row.
- The scripted players are simple, e.g. they do not pick a shield because of an attack. So a person may get more out of it.

**Goals for phase 6**, checked again with the real code:

| Goal | Today |
|---|---|
| No type wins more than 16 of 24 games against the same player with defense towers | 16 |
| Each type has a place where it wins at least 8 of 24 against the computer | shield 13, others more |
| The computer still beats a player who does nothing in about a minute | 60 seconds |
| At most 1 in 10 games is still open after 10 minutes | not reached by all shields |

If the shield misses its goal, its first change is half of the normal production, which won 15 of 24 in the same place.

---

## Implementation Phases

Each phase builds on the one before, so they run one after another and **none can run in parallel**.

### Phase 1: Choosing a Type

Adds `choices` and `upgrade(choice)`, the type as state of the node, and the cannon as the first new type. Without a choice, an upgrade makes a defense tower, so the game plays as before.

- **Files:** `model/level.ts`, `model/node.ts`, `model/game.ts` and tests
- **Tests:** only from level 1 to 2, only one of the choices, never for a main tower, back to the basic type after a loss, and the speed of a cannon's discharge
- **Depends on:** nothing

### Phase 2: The Pop-up

Covers the pop-up with defense and cannon, the pause, and the signs on the board.

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/draw-node.ts`, a new file for the pop-up in `view/`, CSS and tests
- **Tests:** opens only if there is a choice, no time passes while it is open, choosing and cancelling, and nothing is upgraded after the end. Checked in the browser at four sizes.
- **Depends on:** 1

### Phase 3: Shield Tower

- **Files:** `model/level.ts`, `model/node.ts`, `model/game.ts`, `view/draw-node.ts`, `index.html` and tests
- **Tests:** the limit at each level, blocked energy charges it, many small balls at once are blocked, a stronger ball is weakened, own balls are never blocked, and it produces nothing
- **Depends on:** 2

### Phase 4: Link Rules

Adds the link to the model. It cannot be chosen yet.

- **Files:** `model/level.ts`, `model/node.ts`, `model/game.ts` and tests
- **Tests:** each value of a linked tower, two links, only own towers next to it, no link to a link tower, and the end of a link when either tower is lost
- **Depends on:** 3

### Phase 5: Link on the Board

Covers the "Link" button, the line and the type in the pop-up.

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/draw-path.ts`, `view/draw-node.ts`, CSS and tests
- **Tests:** the button shows only for a link tower, linking and ending a link, and the selection ends. Checked in the browser at four sizes.
- **Depends on:** 4

### Phase 6: The Computer and the Balance

The computer does not send small balls at a shield that blocks them, and counts links when it attacks. It chooses a type by the place of the tower, and links to its main tower. Which rule it uses is tested in simulations first. Then the values are tuned towards the goals, and the PR reports the results.

- **Files:** `model/computer.ts`, `model/level.ts` and tests
- **Tests:** what it chooses where, that it discharges at a shield instead of sending, and that the same situation gives the same moves
- **Depends on:** 5

### Phase 7: Remove the Plan

Check that every phase is done, update `README.md` and `AGENTS.md` if needed, and remove this file.

- **Depends on:** all others

---

## Open Questions and Assumptions

Decided: the link tower also produces and sends, the shield blocks up to its own level and takes the energy, the cannon is the extra type, and the computer uses the new types.

Assumptions, please object if one is wrong:

- The type cannot be changed later. Only losing and retaking a tower gives a new choice.
- Cancelling the pop-up costs nothing, and the tower stays full.
- Shield, link and cannon have no armor. That is their price, and what keeps the defense tower useful.
- Several links on one tower add up, and links cannot be chained.
- A linked tower has a higher capacity, so it also needs more energy for its next upgrade.

Not part of this epic: a generator, a choice at later levels, changing the type of a tower, tapping balls, paths across several own towers, and more levels to play.

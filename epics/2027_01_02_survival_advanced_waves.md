# Plan: Advanced waves for Survival Mode

Component: Survival Mode of Energy Grid (`src/games/energy-grid`)

PR strategy: stacked

---

## Overview

Waves of Survival Mode become easier to foresee at the start, and more varied later.

- **Places:** up to wave 25, the waves go around the board clockwise, in patterns that can be learned.
- **Special energy:** from wave 20 on, some waves bring energy with an ability of its own. There are nine kinds.
- **Cannon:** a new power-up lets its ordinary balls fly faster.

The arena does not change.

---

## Rules

### Where waves come in

The 12 spawn points are counted clockwise, starting at the one above the middle of the top row.

| Waves | Places at once | Pattern |
| --- | --- | --- |
| 1 to 12 | 1 | one full round |
| 13 to 18 | 2, opposite of each other | half a round |
| 19 to 22 | 3, evenly distributed | a third of a round |
| 23 to 25 | 4, evenly distributed | a fourth of a round |
| from 26 | at least 4, by chance | one more place every 4 waves, up to all 12 |

Each pattern starts at the top again, and moves on by one place with each wave. So by the end of each pattern, the waves have come in at every place once. The places of the next wave light up before, as today.

### Special energy

Special energy replaces a part of the bundles of a wave, with the same charge. "Used up" means that the last of its energy was destroyed, by your balls, at a tower, or by your shield. What flies on after it overwhelmed a tower is not used up.

| First in wave | Kind | What it does |
| --- | --- | --- |
| 20 | Regenerating | Its charge grows while it flies. |
| 25 | Armor piercing | Ignores the armor of towers. Shields work as usual. |
| 30 | Spark | Once used up, it explodes. All balls nearby are gone, and towers nearby lose half of their energy. |
| 35 | Shield piercing | Ignores shield towers and the shield that you cast. Armor works as usual. |
| 40 | Poison | Infects what used it up. A ball then loses energy until it is gone, and a tower for a few seconds. |
| 45 | Rust | The tower that uses it up loses a level. |
| 50 | Respawn | Once used up, it comes back at a random neutral tower, with its full charge. |
| 52 | Ghost | Flies through your balls. Only towers and your shield stop it. |
| 54 | Jammer | The tower that uses it up produces and sends nothing for a few seconds. |

How often it comes:

| Waves | Special waves | Kinds at once |
| --- | --- | --- |
| 20 to 50 | every 5th | 1, a new one each time |
| 52 to 60 | every 2nd | 1, the two that are left first, then by chance |
| 61 to 69 | each | 2, by chance |
| from 70 | each | 3, by chance |

Exact rules:

- **Regenerating:** the charge grows evenly, by a share of what it had when it came in. What it gains counts as collected too once it is destroyed.
- **Spark:** the explosion reaches a bit more than half a path. So at a tower it does not reach the next one, and in the middle of a path it reaches both ends. It hits balls of both sides, so a spark that is used up early also removes other energy of the wave, which counts as collected. What an explosion removes does not explode, respawn or infect.
- **Respawn:** it comes back only once, as an ordinary bundle, and flies to your main tower on a shortest way. Without a neutral tower, it is gone. So holding the whole board protects you from it. Its second charge can be collected too.
- **Poison:** a ball loses a tenth per second of what it had when it was infected. A tower loses a small share of its capacity per second. If it is infected again, the time starts over.
- **Rust:** never below level 2, so a tower keeps its type. Energy that does not fit anymore is lost.
- **Jammer:** the tower does not discharge either, and its links have no effect meanwhile. It can still be upgraded.
- **Your shield** protects its tower from all of this, except from shield piercing energy. Sparks explode at the shield and respawn energy comes back, but the protected tower is not affected.
- **Shield towers:** weak balls that they take as their own have no effect at all.
- **No tower is lost** by an explosion, poison, rust or a jam alone.

### The cannon

New power-up "Ball speed": the ordinary balls of a cannon fly 20% faster, up to 10 times. So they meet the waves further out. The energy per second stays the same. The power-up for the speed of discharges stays as it is.

Power-ups that you have already are kept, as a missing number counts as 0.

---

## User Flow

### A run

```
  <-        Survival Mode      [||] [>>]
             Wave 29 · 0:07
   +12.3k                  Next: (*) Spark
              (board)
```

- Before a special wave, the top right corner of the board shows the sign and the name of what comes. There is no further explanation in the game.
- Special balls show the sign of their kind instead of their charge. Their size still tells how strong they are. Each kind also has its own color, but the sign is enough to tell them apart.
- On the board you see the explosion, infected balls and towers, jammed towers, and where a ball comes back.

### The store

"Ball speed" is a second button in the group "Cannon".

---

## Architecture Decision

- **A kind of energy is data.** A table in `model/energy-kind.ts` says what is different about a kind while it flies and when it hits: whether it meets balls, which protection it ignores, and how fast it grows. `Ball` has a kind, and ordinary energy is one of them. So balls and nodes do not ask for names of kinds.
- **What happens after energy is used up** is decided in one place, a new file `model/aftermath.ts`. The game tells it which ball was used up, where, and by what. `game.ts` has nearly 400 lines already, so this does not go in there.
- **Nodes only know effects,** not kinds: a node can be poisoned, jammed, or lose a level or a share of its energy, no matter why.
- **The waves are still a function** of their number and random numbers. Up to wave 25, the places do not need random numbers anymore.
- **The spawn points of the map are sorted clockwise,** so a pattern is only arithmetic with their indexes.

### Alternatives Considered

- **A class for each kind:** most kinds differ only in one value, so this would be many small files.
- **Special energy on top of the wave instead of as a part of it:** every special wave would be a jump in strength, on top of its ability.
- **Each explosion can set off the next one:** one hit could empty the whole board, which nobody can foresee.
- **Respawn energy that comes back again and again:** a wave could then never end.
- **Changing the cannon itself:** would change the arena too.

---

## Tech Specs

- **New files:** `model/energy-kind.ts`, `model/aftermath.ts`, `view/energy-signs.ts` (name and sign of each kind), and `view/draw-aftermath.ts` if `draw-node.ts` gets too long.
- **Names in the code:** `view/effects.ts` calls the small rays where balls cancel out "sparks" already. The explosion of spark energy is called `blast` in the code.
- **Distances** are measured on the grid of the model, where all neighbors have the same distance, and not in pixels.
- **Saved data:** one new number in the power-ups, nothing else.
- **Colors** of the kinds go in the `theme.css` of the game.

### Tests

- Places: the exact places of waves 1 to 25, and at least 4 different ones after that.
- Schedule: which waves are special, each kind at its first wave, and two and three kinds at once.
- Each kind: its effect, and that the other protection still works as usual. Collected energy is right, also with energy that grows or comes back.
- Aftermath: protected by your shield, taken by a shield tower, no tower is lost, and no chains.
- The arena: nodes and balls keep their values.
- Simulated runs: each run is lost, as today.

---

## Implementation Phases

Each phase is one PR on top of the previous one. The stack starts with the PR of this plan.

### Phase 1: Faster balls for the cannon

The new power-up and its button. Files: `model/map.ts`, `model/node.ts`, `model/power-ups.ts`, `view/store.ts`, tests.

**Depends on:** the plan

### Phase 2: Waves go around clockwise

Files: `model/survival-map.ts`, `model/waves.ts`, tests.

**Depends on:** phase 1, only because of the stack

### Phase 3: Energy that flies or hits differently

Regenerating, armor piercing, shield piercing and ghost. They do not come in yet. Files: new `model/energy-kind.ts`, `model/ball.ts`, `model/node.ts`, `model/shield.ts`, `model/game.ts`, tests.

**Depends on:** phase 2, only because of the stack

### Phase 4: Energy that weakens what used it up

Poison, rust and jammer. Files: new `model/aftermath.ts`, `model/ball.ts`, `model/node.ts`, `model/game.ts`, tests.

**Depends on:** phase 3

### Phase 5: Energy that explodes or comes back

Spark and respawn. Files: `model/aftermath.ts`, `model/node.ts`, `model/game.ts`, tests.

**Depends on:** phase 4

### Phase 6: Special waves

They come in, have a sign and a color, and are announced. From here on, they can be played. Files: `model/waves.ts`, `survival.ts`, `match.ts`, new `view/energy-signs.ts`, `view/draw-ball.ts`, `view/draw-waves.ts`, `theme.css`, tests.

**Depends on:** phases 2 to 5

### Phase 7: The effects on the board

Explosions, infected and jammed towers, infected balls, and where energy comes back. Files: `view/effects.ts`, `view/draw-node.ts`, `view/draw-ball.ts`, tests.

**Depends on:** phase 6

### Phase 8: Balance

Simulated runs with the players from the last epic. Only waves, special energy and prices change, not the towers. Goals:

- A first run without power-ups lasts about 4 to 6 minutes, as today.
- Each of the next runs gets a bit further, and every run is lost.
- Each kind makes its wave a bit harder than an ordinary one, but none ends most runs on its own.
- Only upgrading the main tower is not the best strategy anymore, if this is possible with these means.

**Depends on:** phase 7

### Phase 9: README and removing the plan

Files: `README.md`, `AGENTS.md` if needed, this file.

**Depends on:** phase 8

No phase can run in parallel with another one, as most of them change the same files.

---

## Open Questions and Assumptions

Decided with the user: ghost, rust and jammer are added to the six kinds from the request. Sparks and poison also affect towers, but softened. Respawn energy comes back once. The power-up makes the ordinary balls of cannons faster.

Assumptions:

- **Few players will see the late kinds soon.** In simulated runs, the first one ended around wave 21 to 25, and the eighth around wave 36 to 43. Even with 1000 of each power-up, it was over at wave 65. So three kinds at once from wave 70 may never be seen. Phase 8 can move the waves of the table "How often it comes" if this turns out to be too late.
- **The order of the kinds** is mine, from simple to nasty.
- **Fewer places than today:** wave 12 comes in at one place instead of four, and wave 25 at four instead of nine. So waves are more concentrated, and easier to prepare for. Phase 8 balances this.
- All numbers that are not in the request, e.g. how long a jam lasts, are first values for phase 8.

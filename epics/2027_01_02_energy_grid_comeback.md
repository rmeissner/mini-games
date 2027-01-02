# Plan: Comebacks in Energy Grid

Component: Energy Grid (`src/games/energy-grid/`)

PR strategy: stacked

---

## Overview

Some positions are nearly impossible to turn around: a tower in front of your main tower can be captured, but is lost again before it gets strong enough to hold. Two changes help:

- **Routes across all towers:** a route can also go over neutral towers and those of others. Balls fight for each tower on the way, and go on once it is yours.
- **A shield from the main tower:** at level 5, your main tower can protect a tower for 5 seconds, once every 2 minutes. Only your energy gets in, and everything may leave.

The computer plays by the same rules.

---

## What I found out

I rebuilt the board from the screenshot (4:16, Generated) and let simple scripted players continue it for 7 minutes.

| Your play | The tower in front |
| --- | --- |
| Collect, then discharge | lost again within 2 seconds |
| All three towers send steadily | held, but it stays at level 1, so nobody wins |
| The same, with routes across it | no better: held or lost again, depending on the target |
| The same, with a shield on your main tower | no change |
| The same, with a shield on it right after the capture | level 3 after 8 seconds, then rarely lost |
| The same, with a shield on it while it is the computer's | level 3 after about 2 minutes, with the second shield |

- **The shield is what turns the position around.** Of the games in which the shielded tower got to level 3, some were won and some stayed open, as the scripts play badly after that.
- **Routes across towers are mostly comfort:** you no longer have to set every route again after each capture or loss. They did not win this position alone.
- **It was not fully lost:** the rules of the Extreme computer, playing your side, won it after about 2:30 even today. But it makes a move for each tower every second, which no person can do.

---

## Architecture Decision

- **No new rule for the balls.** A ball that reaches a tower of someone else already arrives there, and balls already pass a tower once it belongs to their player. Only setting such a route is forbidden today, in `Game.canFollow` and in the drag of the session.
- **The game keeps the shields**, as they belong to a player and not to a tower: a shield stays when the tower changes its owner. `Game.castShield(player, node)` is a move like all others, and ignored if it is not allowed.
- **The shield is checked where balls arrive or pass**, in one place each. So capturing, links, types and the switch need no changes.

### Alternatives Considered

- **Shield only on the main tower:** did not help in the simulation, as the fight is elsewhere.
- **Shield on any tower of the board:** simpler to explain, but it would also cut the supply far behind the front of the other player, which cannot be answered. So the tower has to be yours or next to one of yours.
- **Stronger captured towers**, e.g. with a short protection after each capture: helps whoever is ahead just as much.

---

## User Flow

### Routes

1. You drag from a tower over others, no matter whose they are. The route goes on behind a tower that is not yours.
2. Balls arrive at the first tower that is not yours, and take it as today.
3. Once it is yours, the next balls pass it and go on. If it is lost, they fight for it again. The route stays.

### Shield

1. Your main tower reaches level 5. A round button with a shield icon appears above the other buttons. No tower has to be selected for it.
2. You tap the button, and then a tower. Those that can be chosen are marked, as for links. Another tap on the button cancels.
3. A ring around the tower shows the 5 seconds running out.
4. The button fills up again from the bottom: after 25% of the wait, the upper 75% are still grayed out. It also shows the time that is left, and cannot be pressed until it is full.

```
   ready         25% charged

   .---.           .---.
  /     \         /░░░░░\
 | shield|       |░1:30░░|
  \     /         \█████/
   '---'           '---'

[ Upgrade ]  [ Link ]  [ Pause ]
```

The place of the button is kept free from the start, so that the board does not jump when it appears. More abilities can later be added next to it.

---

## Tech Specs

### Routes

- Each tower of a route still needs a path to the one before, and no tower comes up twice.
- A discharge along such a route ends at the first tower that is not yours. What is left of it after the capture is lost, as today.
- A closed path of The switch still ends a route.

### Shield

| | |
| --- | --- |
| Who | a player whose main tower is at level 5 |
| Where | on a tower of theirs, or one next to it, also a neutral one or one of another player |
| How long | 5 seconds of game time |
| How often | every 120 seconds, counted from the last use. The first one is ready at level 5 |

- Energy of all others that reaches the tower is gone, also if it only wanted to pass, and also if the tower is theirs. A discharge is stopped too.
- What leaves the tower is not affected, no matter whose it is. Its owner also goes on producing.
- A tower that has a shield cannot get a second one.
- The values are data in one place, so that they are easy to change.

### The computer

- It uses the shield on a tower that it would lose, or that it has just captured and that is under attack. The exact rule is found by simulation.
- **Today it would never get that far:** its main tower stops saving at level 2, and reached level 5 in none of 240 simulated games. Saving for more made it weaker in earlier simulations. So it will save for higher levels only in long games, when there is no free tower left and its main tower is not under attack. This is only kept if it does not make the computer weaker.

### Tests

- Routes: across neutral and other towers, going on after the capture, staying after a loss, discharges, closed paths.
- Shield: every row of the table, what gets in and out, passing balls, a change of the owner, three players.
- The board of the screenshot, with a shield: the tower in front gets to level 3.
- The computer: uses the shield, and still beats a player who does nothing on every map.

---

## Implementation Phases

Each phase is one PR on top of the previous one, and depends on it. So no phases run in parallel.

### Phase 1: Routes across all towers

Files: `model/game.ts`, `session.ts`, and how a route is shown in `view/`, tests.

**Depends on:** nothing

### Phase 2: The shield in the rules

`Game.castShield`, its time and its effect. Nothing to see yet. Files: `model/game.ts`, new `model/shield.ts`, tests.

**Depends on:** phase 1

### Phase 3: Use the shield

The icon button with its charge and the time left, choosing a tower, and drawing the ring, which can also be told apart without colors. Files: `index.html`, `session.ts`, `view/page.ts`, new `view/draw-shield.ts`, `theme.css`, tests.

**Depends on:** phase 2

### Phase 4: The computer uses the shield

Files: `model/computer.ts`, `model/difficulty.ts`, tests.

**Depends on:** phase 3

### Phase 5: Balance and removing the plan

Simulated games on all maps, changes of values if needed, the README, and removing this file. Goal: each difficulty still wins at least 70% against the one below it, on all maps that are the same for two players.

**Depends on:** phase 4

---

## Open Questions and Assumptions

- **Each player can use the shield against the other.** Cast on a tower of the other player, it cuts its supply for 5 seconds. This is intended, and the reason for the long wait.
- **Later, in its own epic:** an ability "overdrive", which makes a tower stronger for a short time. As it is an answer to the shield, the shield can then be cast on any tower.
- **Best times stay**, although the rules change.
- **Simulations only show whether a comeback is possible**, not whether it feels right. 5 seconds and 2 minutes are the values to change after playing.

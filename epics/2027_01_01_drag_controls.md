# Plan: Energy Grid Drag Controls

Component: `src/games/energy-grid/`, plus one button less in `index.html`.

PR strategy: stacked

---

## Overview

One tap currently selects, sends or discharges, depending on what was tapped before, so a wrong tap easily does the wrong thing. After this epic, you **drag** from a tower to where it should send, also across several of your own towers. A tap only selects. Holding a tower before the drag discharges it.

The steps: drag to a neighbor → slow time and vibration → hold to discharge → routes in the rules → drag a route → the computer uses routes → remove this plan.

A tower is called "node" in the code, as before.

---

## User Flow

Every gesture starts on one of your towers.

| Gesture | What happens |
|---|---|
| Tap a tower | Selects it, e.g. to upgrade it. It stays selected after an action, until you tap another place. |
| Drag to a neighbor | The tower sends there. |
| Drag across own towers to another one | The tower sends along this route. The balls pass through the towers on the way. |
| Drag into empty space | The tower stops sending and stores its energy. |
| Drag back onto the tower itself | Nothing changes. |
| Let go on a tower that the route cannot reach | Nothing changes. |
| Hold for half a second, then drag | A ring around the tower closes. The tower then discharges along the drag. |
| Hold, then drag into empty space or back | Nothing changes, so a discharge can always be cancelled. |

- **While you drag**, the board shows what letting go would do: the marked route with a ring around its target, or a stop sign at the tower when it would store.
- **Changing your mind:** dragging to another tower continues from the last tower of the route that has a path to it. Dragging back shortens the route.
- **While your finger is down on one of your towers**, the game runs at a quarter of its speed.
- **Each tower that the drag reaches** gives a short vibration, and so does a closed ring. iPhones do not support this for web apps.
- **A selected tower** shows its whole route.
- **Linking stays as it is:** select a link tower, press "Link", and tap the neighbor. It is the only action where a second tap does something, and only after the button.

The "Discharge" button goes away. "Upgrade", "Link" and "Pause" stay.

### Page Layout

```
   drag a route           store               discharge

      (T)  <- ring         ( )                   (T)  <- broken ring
      //                                         //
     //                        x  finger        //
   (own)                      .               (own)
     \\                     .                   \\
      \\                  .                      \\
      [A]               [A] stop sign            [A]  <- closed ring
```

---

## The Rules for Routes

- A node keeps a route instead of a single target: the nodes that its balls visit, one after another. Each one has a path to the next, and no node comes up twice.
- All but the last must be yours when you set the route. The last one can be anyone's.
- **A ball passes a node of its player** without changing its energy, and without charging that node. Each path still takes 5 seconds.
- **If a node on the way is not yours anymore**, the balls arrive there: they attack it or fill it. Once it is yours again, they pass.
- The node on the way keeps its own route. Both streams share the paths.
- Passing balls do not defend a node. They still cancel out balls that they meet on the paths.
- A discharge also follows its route, and keeps its speed.

---

## Architecture Decision

**The session owns the drag.** The view only reports what the finger does: `press(node)`, `dragTo(node)`, `release()` and `cancelDrag()`, where the node is `null` for an empty place. The state has:

```ts
interface Drag {
  readonly from: number
  /** The nodes that it has reached so far, without `from`. */
  readonly route: readonly number[]
  /** What letting go does now. */
  readonly action: 'send' | 'discharge' | 'store' | 'none'
  /** How much of the ring has closed, from 0 to 1. */
  readonly charge: number
}
```

- **The preview cannot be wrong**, as the view draws `action`, and `release` does `action`.
- **The position of the finger stays in the view**, as only the line to the finger needs it.
- **The session slows the time.** The view still reports the real seconds, which the ring needs too.
- **`Mode` loses `'discharge'`.** `'link'` stays.
- **The node gets `route` instead of a single `flow`.** `flow` stays as a getter for the first node of the route, which the arrow and the computer need. `setFlow` becomes `setRoute(player, from, route)`, with an empty route to stop.
- **A ball knows the rest of its route.** When it reaches the end of a path, the game decides whether it passes or arrives, as only the game knows the owner of the node.

### Alternatives Considered

- **Each node on the way forwards what it gets:** no new rule for balls. But dragging a route would then change all nodes on it, and each of them limits how much gets through. You asked for balls that pass.
- **Keep tapping next to dragging:** nothing to relearn, but the misclicks stay.
- **Hold for other actions, e.g. upgrade:** harder to discover, and the buttons for these cause no misclicks.
- **A pause while dragging:** makes the game a puzzle without time pressure. A quarter of the speed is easy to change later.

---

## Tech Specs

**Input.** `view/input.ts` listens to `pointerdown`, `pointermove`, `pointerup` and `pointercancel` of the first finger, and captures the pointer, so that a drag can leave the board. The canvas gets `touch-action: none`, as the browser would else scroll or zoom. A finger that moves fast can skip a node between two events, so the line between them is checked, not only its end.

**Snapping.** While dragging, a node catches the finger within half a unit of the layout, and at least 22px. This is more than for a tap, so that letting go just next to a target does not store by accident. Neighbors are more than one unit apart, so these areas do not overlap, except on very small boards, where the closest one wins.

**What ends a drag without an action:** the tower is lost, the game ends or is paused, or the browser takes over the pointer. If a node on the way is lost, the route ends there.

**Balance.** In a prototype of the rules, the computer of today played against one that uses routes, and both against scripted players that go on to level 3. Each number is the games won out of 144.

| | Wins | Losses |
|---|---|---|
| Computer with routes, against the one of today | 125 | 19 |
| Player **without** routes, against the computer of today | 112 | 22 |
| Player **with** routes, against the computer of today | 137 | 7 |
| Player **without** routes, against a computer with routes | 40 | 104 |
| Player **with** routes, against a computer with routes | 115 | 29 |

- **Routes are very strong**, as nodes on the way no longer limit what gets to the front. So the computer has to use them too.
- **The computer also gets clearly better by that**: a player who does not use routes now loses most games.
- The slow time and fewer misclicks help you, which the simulation does not show.

Goals for phase 6, with the real code:

| Goal | Prototype |
|---|---|
| The computer with routes wins at least 2 of 3 games against the one of today | 125 of 144 |
| A player with routes and level 3 still wins more than half of the games | 115 of 144 |
| A player who does nothing still loses in about a minute | to be checked |

---

## Implementation Phases

Each phase builds on the one before, so they run one after another and **none can run in parallel**. The game can be played after each phase.

### Phase 1: Drag to a Neighbor

Covers sending and storing by drag, tapping that only selects, a tower that stays selected, and the preview. Discharging still uses its button, followed by a drag.

- **Files:** `session.ts`, `view/input.ts`, `view/page.ts`, `view/board.ts`, `view/draw-path.ts`, `view/draw-node.ts`, CSS and tests
- **Tests:** each gesture of the table that applies, what ends a drag, and that a tap never changes a flow. Checked in the browser with touch and mouse.
- **Depends on:** nothing

### Phase 2: Slow Time and Vibration

- **Files:** `session.ts`, `view/page.ts` and tests
- **Tests:** the speed while the finger is down and after it, the timer shows the time of the game, and one vibration per reached tower
- **Depends on:** 1

### Phase 3: Hold to Discharge

Adds the ring and removes the button and its mode.

- **Files:** `index.html`, `session.ts`, `view/page.ts`, `view/draw-node.ts` and tests
- **Tests:** the ring closes in real time, not for a tower with too little energy, and not once the finger has left the tower. Cancelling changes nothing.
- **Depends on:** 2

### Phase 4: Routes in the Rules

Covers `setRoute`, routes for discharges, and balls that pass. The view still sets routes with one node.

- **Files:** `model/ball.ts`, `model/node.ts`, `model/game.ts`, callers and tests
- **Tests:** passing, arriving at a lost node and passing again once it is back, shields and links on the way, meetings on later paths, and routes that are not allowed
- **Depends on:** 3

### Phase 5: Drag a Route

Covers dragging across several towers, changing the route while dragging, and the route of the selected tower.

- **Files:** `session.ts`, `view/draw-path.ts`, `view/board.ts` and tests
- **Tests:** longer, shorter and changed routes, a node that is lost during the drag, and a fast finger. Checked in the browser at four sizes.
- **Depends on:** 4

### Phase 6: The Computer Uses Routes

Towers behind the front send directly to the target of the front. Then the goals above are checked, and the PR reports the results.

- **Files:** `model/computer.ts` and tests
- **Tests:** the route from behind the front, blocked targets, and that the same situation gives the same moves
- **Depends on:** 5

### Phase 7: Remove the Plan

Check that every phase is done, update `README.md` and `AGENTS.md` if needed, and remove this file.

- **Depends on:** all others

---

## Open Questions and Assumptions

Decided: only dragging sends, dragging into empty space stores, holding before the drag discharges, and all four extra ideas are part of it.

Assumptions, please object if one is wrong:

- Balls that pass a tower of yours do not charge it, even if it is nearly empty.
- After a discharge, the tower stops sending, as today.
- Sending to where a tower already sends changes nothing. Today this stops it.
- A route stays when a tower on the way is lost, so the tower helps to win it back.
- Half a second to hold and a quarter of the speed are first values, to be tuned after you played.

Not part of this epic: tapping balls, setting several towers at once, difficulty levels, and more levels to play.

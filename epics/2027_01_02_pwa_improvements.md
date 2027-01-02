# Plan: PWA improvements

Component: app shell (`index.html`, `src/style.css`, `src/`), and the layout of both games

PR strategy: stacked

---

## Overview

- **No extra scrolling:** after a pull to refresh in the installed app, every page can be scrolled a little, which hides the buttons of Energy Grid. It is gone once the app was in the background.
- **A top bar in the menus:** the back arrow and the title always stay at the top, as in Android apps.
- **Build info:** the start page shows at its bottom which build is running, and how long ago it was built.
- **No pull to refresh in games,** as it ends a game of Energy Grid, which is not saved.

---

## Architecture Decision

- **Heights come from the page, not from `dvh`.** Today each page is `100dvh` high, and the boards subtract the rows around them from `100dvh`. The likely cause of the scrolling is that the browser reports a wrong `dvh` after a reload, until the next resize. So the app gets its height from `html` and `body` with `100%`, and a board takes the room that is left in its page (container units, `cqh`, where it needs a number).
- **A page with a game never scrolls.** Even if the browser reports a wrong height, the page cannot be moved then.
- **The top bar is only for the menus:** start, Sudoku and the maps of Energy Grid. A game designs its page freely, so that it can have its own controls, and later e.g. a pause menu. Both games keep the header that they have, with everything in it.
- **The build info is set at build time** by Vite (`define`), so it works offline and always belongs to the running version, not to the newest one.

### The cause is not proven

The scrolling cannot be reproduced in desktop Chromium, and no report of exactly this bug was found. So phase 1 is tested on a real phone, in the installed preview, before it counts as done. If the page still scrolls or a button is hidden, the next step is to show the measured heights (`innerHeight`, `visualViewport`, `100%`, `100dvh` and the insets) in the preview, and to fix what they show.

### Alternatives Considered

- **Measuring the height in JavaScript** and setting it as a CSS variable: depends on an event that may not come after a reload, as with the bug itself. Only if phase 1 does not help.
- **Only hiding what overflows:** stops the scrolling, but the lowest buttons could still be cut off.
- **The top bar in games too:** rejected, as it takes room from the board on phones held sideways, and limits what a game can do.
- **A build number that counts up:** needs the whole git history or a counter outside of the repo. The commit id names the exact code.

---

## User Flow

### Menus

```
  +------------------------------------+
  | <-   Energy Grid                   |   stays while the list scrolls
  +------------------------------------+
  |            Difficulty              |
  |  [Easy] [Normal] [Hard] [Extreme]  |
  |               Map                  |
  |           [ Intro     ]            |
```

- The start page has the same bar, without an arrow.
- The content starts below the bar, instead of in the middle of the screen.
- The bar is the same on phones held sideways.

### Games

The header is always at the top edge, and the board takes the room below it. On phones held sideways, it stays next to the board, as today. "‹ Back" becomes the same arrow as in the menus.

### Build info

- At the bottom of the start page: "Build cb81d6c · 2 hours ago".
- A tap shows the date and time instead, in the time zone of the device: "Build cb81d6c · Jan 2, 2027, 12:45". Another tap goes back.
- The age is updated when the start page is shown, also when the app comes back from the background.

### Pull to refresh

Works in the menus as today. In a game, it does nothing.

---

## Tech Specs

- **Commit id:** `WORKERS_CI_COMMIT_SHA` on Cloudflare, or else `git rev-parse HEAD`. Without both, e.g. in a downloaded archive, the page says "Build unknown". Shown with 7 characters.
- **Age:** `Intl.RelativeTimeFormat`, in the largest unit that fits: "just now" below a minute, then minutes, hours and days.
- **Pull to refresh:** `overscroll-behavior` on the root element while a game is shown.
- **Accessibility:** the arrow is a link called "Back". The build info is a button. Both are at least 44px high.
- The status bar of the phone keeps the color of the background, so the top bar has that color too, with a line below it.
- **Insets:** the bar leaves room for the status bar and for a notch.

### Tests

- Build info: each unit of the age, the tap, a missing commit id, and the update when the page is shown again.
- Router: the heading still gets the focus, and Back still goes to the parent page.
- In Chromium at 320x568, 390x844, 568x320, 844x390 and 1280x800: no page with a game scrolls, all buttons are visible, and the bar stays at the top of a long list.
- On a real phone, in the installed preview: pull to refresh on the start page, then open both games.

---

## Implementation Phases

Each phase is one PR on top of the previous one. They start once the time controls (#99 to #102) are merged, as both change the header of Energy Grid.

### Phase 1: Heights without `dvh`

Fixes the scrolling, puts the header of the games at the top edge, and turns off pull to refresh in games. Files: `src/style.css`, `sudoku.css`, `energy-grid.css`.

**Depends on:** nothing. Needs a test on a real phone.

### Phase 2: The top bar in the menus

Files: `index.html`, `src/style.css`, styles of the games, tests.

**Depends on:** phase 1

### Phase 3: Build info on the start page

Files: `vite.config.ts`, new `src/build-info.ts` with tests, `src/time.ts`, `index.html`, `src/main.ts`, `src/style.css`.

**Depends on:** phase 2. Could run in parallel, but both change the start page.

### Phase 4: README and removing the plan

Files: `README.md`, `AGENTS.md` (the top bar and how a page gets its height), this file.

**Depends on:** phase 3

---

## Open Questions and Assumptions

Decided with the user: the bar is only for the menus, games are free in their design, the sides are used when held sideways, the commit id is shown with the date on a tap, and there is no pull to refresh in games.

Assumptions:

- The phone runs Android with Chrome, as the top bar should look like there.
- A pause menu is only an example of the freedom that games have, and not part of this epic.

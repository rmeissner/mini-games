// Shows the page of index.html that belongs to the hash, so that the browser's back button works.

const PAGES = new Map([
  ['#sudoku', 'sudoku'],
  ['#sudoku/game', 'sudoku-game'],
])

/** Starts showing pages. `hasGame` tells whether there is a game for the game page to show. */
export function setupRouter(hasGame: () => boolean): void {
  // The hash of the page shown last, undefined before the first one.
  let current: string | undefined

  function show(): void {
    // A history entry without state is new, so note which page led to it.
    if (!history.state) history.replaceState({ from: current ?? null }, '')
    // Without a game, e.g. after reloading a solved one, go on to where one can be started.
    if (location.hash === '#sudoku/game' && !hasGame()) {
      goUp('#sudoku')
      return
    }

    const name = PAGES.get(location.hash) ?? 'start'
    for (const page of document.querySelectorAll<HTMLElement>('[data-page]')) {
      page.hidden = page.dataset.page !== name
    }
    const heading = document.querySelector<HTMLElement>(`[data-page="${name}"] h1`)
    const title = heading?.textContent ?? 'Mini Games'
    document.title = name === 'start' ? title : `${title} – Mini Games`
    // Tells screen readers about the new page. Not on load, where nothing has changed.
    if (current !== undefined) heading?.focus()
    current = location.hash
  }

  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-back]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault()
      goUp(link.hash)
    })
  }
  window.onhashchange = show
  show()
}

/**
 * Goes to a parent page without adding a history entry, which would make the back button return
 * here. That is a step back if we came from the parent, and otherwise replaces the current entry.
 */
function goUp(parent: string): void {
  // The start page has an empty hash, which only "#" keeps from loading the page anew.
  if (history.state?.from === parent) history.back()
  else location.replace(parent || '#')
}

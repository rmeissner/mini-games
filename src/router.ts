// Shows the page of index.html that belongs to the hash, so that the browser's back button works.

/** A page besides the start page, which every other hash shows. */
export interface Page {
  hash: string
  /** The value of data-page in index.html. */
  name: string
  /** Where to go instead while the page has nothing to show. */
  fallback?: { hash: string; needed: () => boolean }
}

/** Starts showing the start page and the given pages. */
export function setupRouter(pages: Page[]): void {
  // The hash of the page shown last, undefined before the first one.
  let current: string | undefined

  function show(): void {
    // A history entry without state is new, so note which page led to it.
    if (!history.state) history.replaceState({ from: current ?? null }, '')
    const page = pages.find((candidate) => candidate.hash === location.hash)
    if (page?.fallback?.needed()) {
      goUp(page.fallback.hash)
      return
    }

    const name = page?.name ?? 'start'
    for (const section of document.querySelectorAll<HTMLElement>('[data-page]')) {
      section.hidden = section.dataset.page !== name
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

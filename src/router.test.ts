// @vitest-environment happy-dom
// happy-dom has no real history, so the tests reset the state for new entries and watch back().
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setupRouter } from './router'

/** Made-up pages, as the router does not depend on any game. */
const HTML = `
  <section data-page="start"><h1 tabindex="-1">Mini Games</h1></section>
  <section data-page="chess" hidden><h1 tabindex="-1">Chess</h1></section>
  <section data-page="chess-game" hidden>
    <a href="#chess" data-back>Back</a>
    <h1 tabindex="-1">Chess</h1>
  </section>
`

/** The names of the pages that are not hidden. */
function shown(): (string | undefined)[] {
  const pages = document.querySelectorAll<HTMLElement>('[data-page]:not([hidden])')
  return [...pages].map((page) => page.dataset.page)
}

/** Opens a new history entry, as following a link does. */
async function visit(hash: string): Promise<void> {
  history.replaceState(null, '')
  location.hash = hash
  await new Promise((resolve) => setTimeout(resolve))
}

describe('router', () => {
  const isEmpty = vi.fn<() => boolean>()
  const back = vi.spyOn(history, 'back').mockImplementation(() => {})

  beforeEach(async () => {
    vi.clearAllMocks()
    isEmpty.mockReset()
    window.onhashchange = null
    await visit('#')
    document.body.innerHTML = HTML
    history.replaceState(null, '')
    setupRouter([
      { hash: '#chess', name: 'chess' },
      { hash: '#chess/game', name: 'chess-game', fallback: { hash: '#chess', needed: isEmpty } },
    ])
  })

  it('shows the page of the hash and names it in the title', async () => {
    expect(shown()).toEqual(['start'])

    await visit('#chess')
    expect(shown()).toEqual(['chess'])
    expect(document.title).toBe('Chess – Mini Games')
    expect(document.activeElement?.textContent).toBe('Chess')

    await visit('#unknown')
    expect(shown()).toEqual(['start'])
  })

  it('shows a page with something to show, and goes back with its back link', async () => {
    await visit('#chess')
    await visit('#chess/game')
    expect(shown()).toEqual(['chess-game'])

    document.querySelector<HTMLAnchorElement>('a[data-back]')?.click()
    expect(back).toHaveBeenCalledOnce()
  })

  it('goes to the fallback of a page with nothing to show, without a new history entry', async () => {
    isEmpty.mockReturnValue(true)
    const replace = vi.spyOn(location, 'replace').mockImplementation(() => {})

    await visit('#chess/game')

    expect(replace).toHaveBeenCalledWith('#chess')
    expect(shown()).toEqual(['start'])
  })
})

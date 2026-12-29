// @vitest-environment happy-dom
// happy-dom has no real history, so the tests reset the state for new entries and watch back().
import { beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../index.html?raw'
import { setupRouter } from './router'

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
  const hasGame = vi.fn<() => boolean>()
  const back = vi.spyOn(history, 'back').mockImplementation(() => {})

  beforeEach(async () => {
    vi.clearAllMocks()
    hasGame.mockReset()
    window.onhashchange = null
    await visit('#')
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    document.body.innerHTML = page.body.innerHTML
    history.replaceState(null, '')
    setupRouter(hasGame)
  })

  it('shows the page of the hash and names it in the title', async () => {
    expect(shown()).toEqual(['start'])

    await visit('#sudoku')
    expect(shown()).toEqual(['sudoku'])
    expect(document.title).toBe('Sudoku – Mini Games')
    expect(document.activeElement?.textContent).toBe('Sudoku')

    await visit('#unknown')
    expect(shown()).toEqual(['start'])
  })

  it('shows a running game, and goes back to the selection with its back link', async () => {
    hasGame.mockReturnValue(true)
    await visit('#sudoku')
    await visit('#sudoku/game')
    expect(shown()).toEqual(['sudoku-game'])

    document.querySelector<HTMLAnchorElement>('.game .back')?.click()
    expect(back).toHaveBeenCalledOnce()
  })

  it('redirects to the selection without a game, without a new history entry', async () => {
    const replace = vi.spyOn(location, 'replace').mockImplementation(() => {})

    await visit('#sudoku/game')

    expect(replace).toHaveBeenCalledWith('#sudoku')
    expect(shown()).toEqual(['start'])
  })
})

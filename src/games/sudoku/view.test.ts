// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../../../index.html?raw'
import { PUZZLE } from './test-utils'
import { setupSudoku } from './view'

/** Stands in for the generator worker. By default it answers at once. */
class FakeWorker extends EventTarget {
  static latest: FakeWorker
  static answersAtOnce = true
  difficulty = ''
  terminate = vi.fn()

  postMessage(difficulty: string): void {
    this.difficulty = difficulty
    FakeWorker.latest = this
    if (FakeWorker.answersAtOnce) this.answer()
  }

  answer(): void {
    this.dispatchEvent(new MessageEvent('message', { data: PUZZLE }))
  }
}

function find<T extends HTMLElement = HTMLButtonElement>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

function cell(index: number): HTMLButtonElement {
  return find(`.cell:nth-child(${index + 1})`)
}

function tap(digit: number): void {
  find(`.digit:nth-child(${digit})`).click()
}

function press(key: string, modifiers: KeyboardEventInit = {}): void {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, ...modifiers })
  document.activeElement?.dispatchEvent(event)
}

/** Taps in the solution, except for the given wrong entries. */
function fillBoard(mistakes: Record<number, number> = {}): void {
  PUZZLE.solution.forEach((digit, index) => {
    if (PUZZLE.clues[index] !== 0) return
    cell(index).click()
    tap(mistakes[index] ?? digit)
  })
}

function undoButton(): HTMLButtonElement {
  return find('[data-undo]')
}

function status(): string | null {
  return find('.game [role="status"]').textContent
}

/** The message on the selection page. */
function loading(): string | null {
  return find('[data-page="sudoku"] [role="status"]').textContent
}

/** The cells that can be reached with the Tab key. */
function tabbable(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.cell[tabindex="0"]')]
}

/** Loads the pages anew, as opening the app does. Saved data stays. */
function openApp(): () => boolean {
  const page = new DOMParser().parseFromString(indexHtml, 'text/html')
  document.body.innerHTML = page.body.innerHTML
  return setupSudoku()
}

/** The link to the game in progress, or null while it is hidden. */
function continueLabel(): string | null {
  const link = find<HTMLAnchorElement>('[data-continue]')
  return link.hidden ? null : link.textContent
}

describe('sudoku view', () => {
  const confirm = vi.fn<(message: string) => boolean>()

  beforeEach(() => {
    localStorage.clear()
    confirm.mockReset()
    vi.stubGlobal('confirm', confirm)
    vi.stubGlobal('Worker', FakeWorker)
    FakeWorker.answersAtOnce = true
    const hasGame = openApp()
    expect(hasGame()).toBe(false)
    expect(continueLabel()).toBeNull()
    find('[data-difficulty="easy"]').click()
    expect(hasGame()).toBe(true)
  })

  it('shows the puzzle with labelled cells', () => {
    expect(document.querySelectorAll('.cell')).toHaveLength(81)
    expect(find('.game h1').textContent).toBe('Easy Sudoku')
    expect(cell(0).ariaLabel).toBe('Row 1, column 1: 5, clue')
    expect(cell(11).ariaLabel).toBe('Row 2, column 3: empty')
  })

  it('enters a number into the selected cell and clears it with the same number or Erase', () => {
    cell(2).click()
    tap(4)
    expect(cell(2).textContent).toBe('4')
    expect(cell(2).ariaCurrent).toBe('true')

    tap(4)
    expect(cell(2).textContent).toBe('')

    tap(1)
    find('[data-erase]').click()
    expect(cell(2).textContent).toBe('')
  })

  it('does not change clues', () => {
    cell(0).click()
    tap(9)
    find('[data-erase]').click()

    expect(cell(0).textContent).toBe('5')
    expect(cell(0).classList).toContain('clue')
  })

  it('enables Check only for a full board', () => {
    expect(find('[data-check]').disabled).toBe(true)
    fillBoard()
    expect(find('[data-check]').disabled).toBe(false)
    find('[data-erase]').click()
    expect(find('[data-check]').disabled).toBe(true)
  })

  it('marks wrong cells until they are changed', () => {
    fillBoard({ 2: 9 })
    find('[data-check]').click()

    expect(document.querySelectorAll('.wrong')).toHaveLength(1)
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: 9, wrong')
    expect(status()).toBe('1 wrong number is marked.')

    cell(2).click()
    tap(4)
    expect(document.querySelector('.wrong')).toBeNull()
    expect(status()).toBe('')
  })

  it('announces a solved puzzle and locks the board', () => {
    fillBoard()
    find('[data-check]').click()

    expect(status()).toBe('Solved! Well done.')
    expect(find('[data-check]').hidden).toBe(true)
    expect(find<HTMLAnchorElement>('[data-new-game]').hidden).toBe(false)
    cell(2).click()
    press('Backspace')
    expect(cell(2).textContent).toBe('4')
    expect(find('.digit').disabled).toBe(true)
    expect(find('[data-notes]').disabled).toBe(true)
    expect(find('[data-undo]').disabled).toBe(true)
  })

  it('is played with the keyboard', () => {
    expect(tabbable()).toEqual([cell(0)])

    cell(0).focus()
    press('ArrowLeft')
    press('ArrowUp')
    expect(document.activeElement).toBe(cell(0))

    press('ArrowDown')
    press('ArrowRight')
    press('ArrowRight')
    expect(document.activeElement).toBe(cell(11))
    expect(tabbable()).toEqual([cell(11)])

    press('2')
    expect(cell(11).textContent).toBe('2')
    for (const key of ['Backspace', 'Delete', '0']) {
      press('7')
      press(key)
      expect(cell(11).textContent).toBe('')
    }
  })

  it('notes numbers while Notes is on', () => {
    const notes = find('[data-notes]')
    cell(2).click()
    expect(notes.ariaPressed).toBe('false')
    notes.click()
    expect(notes.ariaPressed).toBe('true')

    tap(4)
    tap(1)
    expect(cell(2).textContent).toBe('14')
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: empty, notes 1, 4')

    notes.click()
    tap(2)
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: 2')
    find('[data-erase]').click()
    expect(cell(2).textContent).toBe('14')
    find('[data-erase]').click()
    expect(cell(2).textContent).toBe('')
  })

  it('switches Notes with the N key and undoes with Ctrl or Cmd and Z', () => {
    cell(2).focus()
    press('n')
    press('7')
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: empty, notes 7')
    press('N')
    press('7')
    expect(cell(2).textContent).toBe('7')

    press('z', { ctrlKey: true })
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: empty, notes 7')
    press('z', { metaKey: true })
    expect(cell(2).textContent).toBe('')
  })

  it('enables Undo only when there is something to undo, also after opening again', () => {
    expect(undoButton().disabled).toBe(true)
    cell(2).click()
    tap(4)
    expect(undoButton().disabled).toBe(false)

    openApp()
    undoButton().focus()
    undoButton().click()

    expect(cell(2).textContent).toBe('')
    expect(undoButton().disabled).toBe(true)
    // The focus stays on the page, so that the keys keep working.
    expect(document.activeElement).toBe(find('[data-notes]'))
  })

  it('asks before replacing a game that only has notes', () => {
    find('[data-notes]').click()
    cell(2).click()
    tap(4)

    find('[data-difficulty="easy"]').click()

    expect(confirm).toHaveBeenCalledOnce()
    expect(cell(2).textContent).toBe('4')
  })

  it('restores the game and its marks when the app is opened again', () => {
    fillBoard({ 2: 9 })
    find('[data-check]').click()

    const hasGame = openApp()

    expect(hasGame()).toBe(true)
    expect(continueLabel()).toBe('Continue (Easy)')
    expect(find('.game h1').textContent).toBe('Easy Sudoku')
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: 9, wrong')
    expect(cell(3).textContent).toBe('6')
    expect(status()).toBe('1 wrong number is marked.')
  })

  it('asks before replacing a game with entries, and keeps it if declined', () => {
    find('[data-difficulty="medium"]').click()
    expect(confirm).not.toHaveBeenCalled()

    cell(2).click()
    tap(4)
    find('[data-difficulty="easy"]').click()
    expect(confirm).toHaveBeenCalledOnce()
    expect(cell(2).textContent).toBe('4')

    confirm.mockReturnValue(true)
    find('[data-difficulty="easy"]').click()
    expect(cell(2).textContent).toBe('')
    openApp()
    expect(cell(2).textContent).toBe('')
  })

  it('removes a solved game, but keeps showing it', () => {
    fillBoard()
    find('[data-check]').click()

    expect(continueLabel()).toBeNull()
    expect(cell(2).textContent).toBe('4')
    find('[data-difficulty="easy"]').click()
    expect(confirm).not.toHaveBeenCalled()

    fillBoard()
    find('[data-check]').click()
    expect(openApp()()).toBe(false)
    expect(continueLabel()).toBeNull()
  })
})

describe('sudoku view while a puzzle is generated', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', FakeWorker)
    FakeWorker.answersAtOnce = false
    localStorage.clear()
    history.replaceState(null, '', '#sudoku')
    openApp()
    find('[data-difficulty="expert"]').click()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a loading state after a moment, then opens the puzzle', () => {
    expect(FakeWorker.latest.difficulty).toBe('expert')
    expect(find('[data-cancel]').hidden).toBe(true)
    const first = FakeWorker.latest
    find('[data-difficulty="easy"]').click()
    expect(FakeWorker.latest).toBe(first)

    vi.runAllTimers()
    expect(loading()).toBe('Creating your puzzle…')
    expect(find('[data-levels]').hidden).toBe(true)
    expect(document.activeElement).toBe(find('[data-cancel]'))

    FakeWorker.latest.answer()
    expect(location.hash).toBe('#sudoku/game')
    expect(continueLabel()).toBe('Continue (Easy)')
    expect(loading()).toBe('')
    expect(find('[data-levels]').hidden).toBe(false)
    expect(FakeWorker.latest.terminate).toHaveBeenCalled()
  })

  it.each([
    ['cancelling', () => find('[data-cancel]').click()],
    ['leaving the page', () => window.dispatchEvent(new HashChangeEvent('hashchange'))],
  ])('stops the worker and ignores a late puzzle after %s', (_, stop) => {
    vi.runAllTimers()

    stop()

    expect(FakeWorker.latest.terminate).toHaveBeenCalled()
    expect(find('[data-levels]').hidden).toBe(false)
    expect(find('[data-cancel]').hidden).toBe(true)
    FakeWorker.latest.answer()
    expect(location.hash).toBe('#sudoku')
    expect(continueLabel()).toBeNull()
  })

  it('returns the focus to the difficulty after cancelling', () => {
    vi.runAllTimers()

    find('[data-cancel]').click()

    expect(document.activeElement).toBe(find('[data-difficulty="expert"]'))
  })

  it('keeps the game in progress when cancelled', () => {
    FakeWorker.latest.answer()
    history.replaceState(null, '', '#sudoku')
    cell(2).click()
    tap(4)
    vi.stubGlobal('confirm', () => true)

    find('[data-difficulty="hard"]').click()
    vi.runAllTimers()
    find('[data-cancel]').click()

    expect(cell(2).textContent).toBe('4')
    expect(continueLabel()).toBe('Continue (Easy)')
  })

  it('ignores a puzzle that arrives after the address changed', () => {
    history.replaceState(null, '', '#')

    FakeWorker.latest.answer()

    expect(continueLabel()).toBeNull()
  })

  it('tells about a failed worker and lets the player try again', () => {
    const failed = FakeWorker.latest

    failed.dispatchEvent(new Event('error'))

    expect(loading()).toBe('The puzzle could not be created. Please try again.')
    expect(find('[data-levels]').hidden).toBe(false)
    find('[data-difficulty="expert"]').click()
    expect(FakeWorker.latest).not.toBe(failed)
    expect(loading()).toBe('')
  })
})

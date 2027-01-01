// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import type { Page } from '../../../router'
import { PUZZLE, TRIPLE_PUZZLE } from '../test-utils'
import { setupSudoku } from './page'

/** What an empty cell shows at the start. */
const ALL_NOTES = '123456789'

/** Stands in for the generator worker. By default it answers at once. */
class FakeWorker extends EventTarget {
  static latest: FakeWorker
  static answersAtOnce = true
  static puzzle = PUZZLE
  difficulty = ''
  terminate = vi.fn()

  postMessage(difficulty: string): void {
    this.difficulty = difficulty
    FakeWorker.latest = this
    if (FakeWorker.answersAtOnce) this.answer()
  }

  answer(): void {
    this.dispatchEvent(new MessageEvent('message', { data: FakeWorker.puzzle }))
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

/** The numbers of the cells with this class. */
function cellsWith(className: string): number[] {
  return [...document.querySelectorAll('.cell')].flatMap((button, index) =>
    button.classList.contains(className) ? [index] : [],
  )
}

function status(): string | null {
  return find('.controls p').textContent
}

function dialog(): HTMLDialogElement {
  return find<HTMLDialogElement>('.result')
}

/** The title and the lines of the result screen, or null while it is closed. */
function resultText(): (string | null)[] | null {
  if (!dialog().open) return null
  return [...document.querySelectorAll('.result h2, .result p')].map((line) => line.textContent)
}

/** The labels of the buttons that the result screen offers. */
function actions(): (string | null)[] {
  return [...document.querySelectorAll<HTMLElement>('.result .menu > :not([hidden])')].map(
    (button) => button.textContent,
  )
}

/** The title and the step of the hint, or null while it is closed. */
function hintText(): (string | null)[] | null {
  if (find('.hint').hidden) return null
  return [...document.querySelectorAll('.hint h2, .hint p:not([hidden])')].map(
    (line) => line.textContent,
  )
}

/** Opens the hint and agrees to get help. Before that, a free check is used if it has to be. */
function openHint(): void {
  vi.stubGlobal('confirm', () => true)
  const button = find('[data-hint]')
  if (button.textContent !== 'Hint') {
    button.click()
    find('[data-close-hint]').click()
  }
  button.click()
}

/** The labels of the buttons that the hint offers. */
function hintActions(): (string | null)[] {
  return [...document.querySelectorAll('.hint button:not([hidden])')].map(
    (button) => button.textContent,
  )
}

/** The message on the selection page. */
function loading(): string | null {
  return find('[data-page="sudoku"] [role="status"]').textContent
}

/** The cells that can be reached with the Tab key. */
function tabbable(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.cell[tabindex="0"]')]
}

/** Records the listeners that the app adds to the window and the document. */
let listenerSpies: { target: EventTarget; spy: MockInstance<EventTarget['addEventListener']> }[] =
  []

/** Removes these listeners, so that an app opened before does not react anymore. */
function closeApp(): void {
  for (const { target, spy } of listenerSpies) {
    for (const [type, listener] of spy.mock.calls) target.removeEventListener(type, listener)
    spy.mockRestore()
  }
  listenerSpies = []
}

/** The pages that the app passed to the router when it was opened last. */
let pages: Page[] = []

/**
 * Loads the pages anew, as opening the app does. Saved data stays. Returns a function that tells
 * whether there is a game for the game page to show.
 */
function openApp(): () => boolean {
  closeApp()
  listenerSpies = [window, document].map((target: EventTarget) => ({
    target,
    spy: vi.spyOn(target, 'addEventListener'),
  }))
  const page = new DOMParser().parseFromString(indexHtml, 'text/html')
  document.body.innerHTML = page.body.innerHTML
  pages = setupSudoku()
  const game = pages.find((candidate) => candidate.hash === '#sudoku/game')
  return () => game?.fallback?.needed() === false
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
    FakeWorker.puzzle = PUZZLE
    const hasGame = openApp()
    expect(hasGame()).toBe(false)
    expect(continueLabel()).toBeNull()
    find('[data-difficulty="easy"]').click()
    expect(hasGame()).toBe(true)
  })

  it('names only pages that index.html has', () => {
    const missing = pages.filter(({ name }) => !document.querySelector(`[data-page="${name}"]`))

    expect(pages).toHaveLength(2)
    expect(missing).toEqual([])
  })

  it('shows the puzzle with labelled cells', () => {
    expect(document.querySelectorAll('.cell')).toHaveLength(81)
    expect(find('.game h1').textContent).toBe('Easy Sudoku')
    expect(cell(0).ariaLabel).toBe('Row 1, column 1: 5, clue')
    expect(cell(11).ariaLabel).toBe('Row 2, column 3: empty, notes 1, 2, 3, 4, 5, 6, 7, 8, 9')
  })

  it('enters a number into the selected cell and clears it with the same number or Erase', () => {
    cell(2).click()
    tap(4)
    expect(cell(2).textContent).toBe('4')
    expect(cell(2).ariaCurrent).toBe('true')

    tap(4)
    expect(cell(2).textContent).toBe(ALL_NOTES)

    tap(1)
    find('[data-erase]').click()
    expect(cell(2).textContent).toBe(ALL_NOTES)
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

  it('marks the cells in conflict, including clues, and keeps them after opening again', () => {
    cell(2).click()
    tap(5)
    expect(cellsWith('conflict')).toEqual([0, 2])
    expect(cell(0).ariaLabel).toBe('Row 1, column 1: 5, clue, conflict')
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: 5, conflict')

    openApp()
    expect(cellsWith('conflict')).toEqual([0, 2])

    cell(2).click()
    find('[data-erase]').click()
    expect(cellsWith('conflict')).toEqual([])
    expect(cell(0).ariaLabel).toBe('Row 1, column 1: 5, clue')
  })

  it('checks a full board by itself, and marks wrong cells until they are changed', () => {
    fillBoard({ 2: 9 })

    expect(cellsWith('wrong')).toEqual([2])
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: 9, wrong, conflict')
    expect(status()).toBe('1 wrong number is marked.')

    cell(2).click()
    find('[data-erase]').click()
    expect(cellsWith('wrong')).toEqual([])
    expect(status()).toBe('')
  })

  it('announces a solved puzzle and locks the board', () => {
    fillBoard({ 2: 9 })
    find('.result [data-close]').click()
    cell(2).click()
    tap(4)

    expect(status()).toMatch(/^Solved in 0:0\d\./)
    expect(find<HTMLAnchorElement>('[data-new-game]').hidden).toBe(false)
    expect(resultText()?.[0]).toBe('Solved!')
    expect(actions()).toEqual(['New game', 'Show board'])
    expect(document.activeElement).toBe(find('.result [data-close]'))
    // Keys behind the dialog do nothing to the board.
    press('Backspace')
    press('9')
    expect(cell(2).textContent).toBe('4')

    find('.result [data-close]').click()
    expect(dialog().open).toBe(false)
    expect(document.activeElement).toBe(cell(2))
    cell(2).click()
    press('Backspace')
    press('9')
    expect(cell(2).textContent).toBe('4')
    expect(find('.digit').disabled).toBe(true)
    expect(find('[data-notes]').disabled).toBe(true)
    expect(find('[data-undo]').disabled).toBe(true)
  })

  it('opens the result screen after each check with mistakes, and on return', () => {
    history.replaceState(null, '', '#sudoku/game')
    fillBoard({ 2: 9 })

    expect(resultText()).toEqual(['Not quite', '1 number is wrong', 'Time 0:00'])
    expect(actions()).toEqual(['Undo mistakes', 'Keep playing'])
    find('.result [data-close]').click()
    expect(cellsWith('wrong')).toEqual([2])
    // A clue cannot be changed, so no check runs.
    cell(0).click()
    tap(1)
    expect(dialog().open).toBe(false)

    // The next number on the full board is checked again.
    cell(3).click()
    tap(1)
    expect(resultText()?.[1]).toBe('2 numbers are wrong')

    history.replaceState(null, '', '#sudoku')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(dialog().open).toBe(false)
    history.replaceState(null, '', '#sudoku/game')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(resultText()?.[1]).toBe('2 numbers are wrong')
  })

  it('undoes mistakes from the result screen, also after opening again', () => {
    history.replaceState(null, '', '#sudoku/game')
    cell(2).click()
    tap(4)
    PUZZLE.solution.forEach((digit, index) => {
      if (index <= 2 || PUZZLE.clues[index] !== 0) return
      cell(index).click()
      tap(index === 3 ? 1 : digit)
    })
    openApp()
    expect(resultText()?.[1]).toBe('1 number is wrong')

    find('.result [data-undo-mistakes]').click()

    expect(dialog().open).toBe(false)
    expect([cell(2).textContent, cell(3).textContent, cell(5).textContent]).toEqual([
      '4',
      ALL_NOTES,
      ALL_NOTES,
    ])
    expect(cellsWith('wrong')).toEqual([])
    expect(status()).toBe('')
    expect(document.activeElement).toBe(cell(0))
  })

  it('offers no undo when there is nothing to take back', () => {
    history.replaceState(null, '', '#sudoku/game')
    fillBoard({ 2: 9 })
    const saved = JSON.parse(localStorage.getItem('sudoku-game') ?? 'null')
    closeApp()
    localStorage.setItem('sudoku-game', JSON.stringify({ ...saved, history: [] }))

    openApp()

    expect(actions()).toEqual(['Keep playing'])
  })

  it('shows the next number in a hint, until it is closed or the board changes', () => {
    openHint()

    const [title, step] = hintText() ?? []
    const [, row, column, digit] = title?.match(/^Row (\d), column (\d) is (\d)$/) ?? []
    const index = (Number(row) - 1) * 9 + Number(column) - 1
    expect(PUZZLE.solution[index]).toBe(Number(digit))
    expect(step).toMatch(/single: only/)
    expect(cellsWith('hint-pattern')).toEqual([index])
    expect(hintActions()).toEqual(['Close'])
    expect(cell(index).ariaCurrent).toBe('true')
    expect(cell(index).querySelector('.hinted')?.textContent).toBe(digit)
    expect(document.activeElement).toBe(find('[data-close-hint]'))

    find('[data-close-hint]').click()
    expect(hintText()).toBeNull()
    expect(cellsWith('hint-pattern')).toEqual([])
    expect(cell(index).textContent).toBe(ALL_NOTES)
    expect(document.activeElement).toBe(cell(index))

    openHint()
    press(String(digit))
    expect(cell(index).textContent).toBe(digit)
    expect(hintText()).toBeNull()
  })

  it('leads through the steps of a hint, and gives the number at the last one', () => {
    FakeWorker.puzzle = TRIPLE_PUZZLE
    find('[data-difficulty="expert"]').click()
    find('[data-notes]').click()
    cell(27).click()
    find('[data-erase]').click()
    tap(3)
    cell(1).click()

    openHint()
    expect(hintText()).toEqual(['Step 1 of 2', 'Naked triple: 1, 2 and 8 in the middle left box'])
    expect(cellsWith('hint-pattern')).toEqual([36, 45, 46])
    expect(cellsWith('hint-affected')).toEqual([27, 28, 29, 37, 38])
    // What is possible, and not the note.
    expect(cell(27).textContent).toBe('127')
    expect(cell(27).querySelectorAll('.crossed-off')).toHaveLength(2)
    expect(cell(27).ariaLabel).toBe('Row 4, column 1: empty, possible 1, 2, 7, cross off 1, 2')
    expect(cell(1).ariaCurrent).toBe('true')
    expect(find('[data-back-step]').disabled).toBe(true)

    find('[data-next-step]').focus()
    find('[data-next-step]').click()
    expect(hintText()).toEqual(['Row 4, column 1 is 7', 'Naked single: only 7 fits here'])
    expect(cellsWith('hint-pattern')).toEqual([27])
    expect(cell(27).ariaCurrent).toBe('true')
    expect(cell(27).querySelector('.hinted')?.textContent).toBe('7')
    // What the first step crossed off is gone.
    expect(cell(27).ariaLabel).toBe('Row 4, column 1: empty, possible 7, part of the hint')
    // The button that was used is disabled now.
    expect(document.activeElement).toBe(find('[data-close-hint]'))

    find('[data-back-step]').click()
    expect(cellsWith('hint-pattern')).toEqual([36, 45, 46])

    find('[data-close-hint]').click()
    expect(cellsWith('hint-affected')).toEqual([])
    expect(cell(27).ariaLabel).toBe('Row 4, column 1: empty, notes 3')
  })

  it('offers three free checks, each until the next change of a number, and else hints', () => {
    const button = find('[data-hint]')
    expect(button.textContent).toBe('Check (3)')
    button.click()
    expect(hintText()).toEqual(['No mistakes so far'])
    expect(hintActions()).toEqual(['Close'])
    expect(document.activeElement).toBe(find('[data-close-hint]'))
    find('[data-close-hint]').click()
    expect(button.textContent).toBe('Hint')

    cell(2).click()
    tap(1)
    expect(button.textContent).toBe('Check (2)')
    button.click()
    expect(hintText()).toEqual(['1 number is wrong'])
    expect(hintActions()).toEqual(['Show mistakes', 'Close'])
    openApp()
    expect(find('[data-hint]').textContent).toBe('Hint')

    cell(2).click()
    tap(4)
    find('[data-hint]').click()
    cell(3).click()
    tap(1)
    expect(find('[data-hint]').textContent).toBe('Hint')
    expect(confirm).not.toHaveBeenCalled()
  })

  it('asks once before help ends the chance of a best time', () => {
    const button = find('[data-hint]')
    button.click()
    find('[data-close-hint]').click()

    confirm.mockReturnValue(false)
    button.click()
    expect(hintText()).toBeNull()
    expect(confirm).toHaveBeenCalledOnce()

    confirm.mockReturnValue(true)
    button.click()
    expect(hintText()).not.toBeNull()
    find('[data-close-hint]').click()
    button.click()
    expect(hintText()).not.toBeNull()
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it('gives no hint while a number is wrong', () => {
    cell(2).click()
    tap(1)

    openHint()

    expect(hintText()).toEqual(['1 number is wrong. Correct it first.'])
    expect(hintActions()).toEqual(['Show mistakes', 'Close'])
    expect(cellsWith('wrong')).toEqual([])
    expect(cell(2).ariaCurrent).toBe('true')
  })

  it('shows all mistakes until the next change', () => {
    cell(2).click()
    tap(1)
    cell(3).click()
    tap(1)
    openHint()

    find('[data-show-mistakes]').click()
    expect(cellsWith('wrong')).toEqual([2, 3])
    expect(status()).toBe('2 wrong numbers are marked.')
    expect(hintActions()).toEqual(['Undo mistakes', 'Close'])

    // They stay after closing the hint, which then offers to undo them right away.
    find('[data-close-hint]').click()
    expect(cellsWith('wrong')).toEqual([2, 3])
    openHint()
    expect(hintActions()).toEqual(['Undo mistakes', 'Close'])
    find('[data-close-hint]').click()

    // Any change removes all marks, also a change of another cell.
    cell(5).click()
    tap(8)
    expect(cellsWith('wrong')).toEqual([])
    expect(status()).toBe('')
    openHint()
    expect(hintActions()).toEqual(['Show mistakes', 'Close'])
  })

  it('goes back to the last board without mistakes from the hint', () => {
    cell(2).click()
    tap(4)
    cell(3).click()
    tap(1)
    cell(5).click()
    tap(8)
    openHint()
    find('[data-show-mistakes]').click()

    find('[data-reset]').click()

    expect([2, 3, 5].map((index) => cell(index).textContent)).toEqual(['4', ALL_NOTES, ALL_NOTES])
    expect(cellsWith('wrong')).toEqual([])
    expect(hintText()).toBeNull()
  })

  it('offers to undo mistakes that the final check has marked', () => {
    fillBoard({ 2: 9 })
    find('[data-close]').click()

    openHint()

    expect(hintActions()).toEqual(['Undo mistakes', 'Close'])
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
      expect(cell(11).textContent).toBe(ALL_NOTES)
    }
  })

  it('notes numbers while Notes is on', () => {
    const notes = find('[data-notes]')
    cell(2).click()
    find('[data-erase]').click()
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
    press('0')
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

    expect(cell(2).textContent).toBe(ALL_NOTES)
    expect(undoButton().disabled).toBe(true)
    // The focus stays on the page, so that the keys keep working.
    expect(document.activeElement).toBe(find('[data-notes]'))
  })

  it('asks before replacing a game with changed notes only', () => {
    find('[data-notes]').click()
    cell(2).click()
    tap(4)

    find('[data-difficulty="easy"]').click()

    expect(confirm).toHaveBeenCalledOnce()
    expect(cell(2).textContent).toBe('12356789')
  })

  it('removes all numbers, or all notes in notes mode, when Erase is held', () => {
    vi.useFakeTimers()
    const erase = find('[data-erase]')
    function hold(): void {
      erase.dispatchEvent(new PointerEvent('pointerdown'))
      vi.advanceTimersByTime(500)
      erase.dispatchEvent(new PointerEvent('pointerup'))
      erase.dispatchEvent(new MouseEvent('click', { detail: 1 }))
    }
    cell(2).click()
    tap(4)

    confirm.mockReturnValue(false)
    hold()
    expect(confirm).toHaveBeenLastCalledWith('Remove all numbers you entered?')
    expect(cell(2).textContent).toBe('4')

    confirm.mockReturnValue(true)
    hold()
    expect([2, 3, 0].map((index) => cell(index).textContent)).toEqual([ALL_NOTES, ALL_NOTES, '5'])

    // No numbers are left to ask about, but there are notes.
    hold()
    expect(confirm).toHaveBeenCalledTimes(2)
    tap(4)
    find('[data-notes]').click()
    hold()
    expect(confirm).toHaveBeenLastCalledWith('Remove all notes?')
    expect([2, 3, 0].map((index) => cell(index).textContent)).toEqual(['4', '', '5'])
    vi.useRealTimers()
  })

  it('restores the game and its marks when the app is opened again', () => {
    fillBoard({ 2: 9 })

    const hasGame = openApp()

    expect(hasGame()).toBe(true)
    expect(continueLabel()).toBe('Continue (Easy)')
    expect(find('.game h1').textContent).toBe('Easy Sudoku')
    expect(cell(2).ariaLabel).toBe('Row 1, column 3: 9, wrong, conflict')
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
    expect(cell(2).textContent).toBe(ALL_NOTES)
    openApp()
    expect(cell(2).textContent).toBe(ALL_NOTES)
  })

  it('removes a solved game, but keeps showing it', () => {
    fillBoard()

    expect(continueLabel()).toBeNull()
    expect(cell(2).textContent).toBe('4')
    find('[data-difficulty="easy"]').click()
    expect(confirm).not.toHaveBeenCalled()

    fillBoard()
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

describe('sudoku timer', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', FakeWorker)
    FakeWorker.answersAtOnce = true
    localStorage.clear()
    hidden.mockReturnValue(false)
    history.replaceState(null, '', '#sudoku')
    openApp()
    find('[data-difficulty="easy"]').click()
    visit('#sudoku/game')
  })

  afterEach(() => {
    closeApp()
    vi.useRealTimers()
  })

  function visit(hash: string): void {
    history.replaceState(null, '', hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }

  function setHidden(value: boolean): void {
    hidden.mockReturnValue(value)
    document.dispatchEvent(new Event('visibilitychange'))
  }

  function time(): string | null {
    return find('[role="timer"]').textContent
  }

  function savedTime(): number {
    return JSON.parse(localStorage.getItem('sudoku-game') ?? 'null').time
  }

  function solveAfter(seconds: number): void {
    vi.advanceTimersByTime(seconds * 1000)
    fillBoard()
  }

  function playAgain(): void {
    visit('#sudoku')
    find('[data-difficulty="easy"]').click()
    visit('#sudoku/game')
  }

  it('runs only while the game is shown and the app is visible', () => {
    vi.advanceTimersByTime(3000)
    expect(time()).toBe('0:03')

    setHidden(true)
    setHidden(true)
    expect(savedTime()).toBe(3000)
    vi.advanceTimersByTime(60_000)
    setHidden(false)
    setHidden(false)
    vi.advanceTimersByTime(2000)
    expect(time()).toBe('0:05')

    visit('#sudoku')
    vi.advanceTimersByTime(60_000)
    expect(vi.getTimerCount()).toBe(0)
    visit('#sudoku/game')
    vi.advanceTimersByTime(1000)
    expect(time()).toBe('0:06')
  })

  it('saves the time now and then, on closing, and continues it when opened again', () => {
    vi.advanceTimersByTime(7000)
    expect(savedTime()).toBe(5000)

    window.dispatchEvent(new Event('pagehide'))
    expect(savedTime()).toBe(7000)
    vi.advanceTimersByTime(60_000)
    // Back from the back/forward cache.
    window.dispatchEvent(new Event('pageshow'))
    vi.advanceTimersByTime(1000)
    expect(time()).toBe('0:08')

    window.dispatchEvent(new Event('pagehide'))
    openApp()
    expect(time()).toBe('0:08')
    vi.advanceTimersByTime(1000)
    expect(time()).toBe('0:09')
  })

  it('starts anew with a new game', () => {
    vi.advanceTimersByTime(3000)
    visit('#sudoku')
    find('[data-difficulty="easy"]').click()

    expect(time()).toBe('0:00')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops when solved, and shows the best time of the difficulty', () => {
    const easy = find('[data-difficulty="easy"]')
    expect(easy.textContent).toBe('Easy')

    solveAfter(250)
    vi.advanceTimersByTime(5000)
    expect(time()).toBe('4:10')
    expect(status()).toBe('Solved in 4:10. New best time!')
    expect(resultText()).toEqual(['Solved!', 'Time 4:10', 'New best time!'])
    expect(easy.textContent).toBe('Easy Best 4:10')
    expect(find('[data-difficulty="medium"]').textContent).toBe('Medium')

    playAgain()
    solveAfter(300)
    expect(status()).toBe('Solved in 5:00.')
    expect(resultText()).toEqual(['Solved!', 'Time 5:00', 'Best time 4:10'])
    expect(easy.textContent).toBe('Easy Best 4:10')

    playAgain()
    solveAfter(3600)
    playAgain()
    solveAfter(100)
    expect(status()).toBe('Solved in 1:40. New best time!')
    expect(resultText()).toEqual(['Solved!', 'Time 1:40', 'New best time!', 'Previous best 4:10'])
    openApp()
    expect(find('[data-difficulty="easy"]').textContent).toBe('Easy Best 1:40')
  })

  it('pauses while the result screen shows mistakes', () => {
    vi.advanceTimersByTime(3000)
    fillBoard({ 2: 9 })
    setHidden(true)
    setHidden(false)
    vi.advanceTimersByTime(60_000)
    expect(time()).toBe('0:03')

    // As Escape does it too.
    dialog().close()
    vi.advanceTimersByTime(2000)
    expect(time()).toBe('0:05')
  })

  it('sets no best time when a hint was used, also after opening again', () => {
    openHint()
    openApp()

    solveAfter(10)

    expect(resultText()).toEqual(['Solved!', 'Time 0:10', 'Does not count as a best time'])
    expect(find('[data-difficulty="easy"]').textContent).toBe('Easy')
  })

  it('sets no best time when mistakes were shown', () => {
    cell(2).click()
    tap(1)
    openHint()
    find('[data-show-mistakes]').click()
    find('[data-reset]').click()

    solveAfter(10)

    expect(resultText()).toContain('Does not count as a best time')
  })

  it('sets no best time with a game saved before there was a timer', () => {
    const saved = JSON.parse(localStorage.getItem('sudoku-game') ?? 'null')
    const { time: _, timed, ...old } = saved
    closeApp()
    localStorage.setItem('sudoku-game', JSON.stringify({ ...old, version: 2 }))
    openApp()

    solveAfter(10)

    expect(status()).toBe('Solved in 0:10.')
    expect(find('[data-difficulty="easy"]').textContent).toBe('Easy')
  })
})

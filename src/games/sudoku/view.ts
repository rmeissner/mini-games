// Connects the Sudoku pages of index.html with the game state.

import './sudoku.css'
import { CELLS, DIGITS } from './board'
import { check, createGame, type Game, isClue, isFull, setCell } from './game'
import { setupGeneration } from './generation'
import type { Difficulty, Puzzle } from './generator'
import { loadGame, saveGame } from './storage'

const NAMES: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
}

/** Row and column steps of the arrow keys. */
const ARROWS = new Map([
  ['ArrowUp', [-1, 0]],
  ['ArrowDown', [1, 0]],
  ['ArrowLeft', [0, -1]],
  ['ArrowRight', [0, 1]],
])

/** The elements of the game page that change while playing. */
interface Screen {
  page: HTMLElement
  heading: HTMLElement
  cells: HTMLButtonElement[]
  digits: HTMLButtonElement[]
  erase: HTMLButtonElement
  check: HTMLButtonElement
  status: HTMLElement
  newGame: HTMLElement
  /** The link on the selection page that leads back to an unsolved game. */
  resume: HTMLElement
}

interface State {
  game?: Game
  selected?: number
}

/** Sets up the Sudoku pages. Returns a function that tells whether there is a game to show. */
export function setupSudoku(): () => boolean {
  const screen = createScreen()
  const state: State = { game: loadGame() }
  if (state.game) showGame(screen, state)

  const generate = setupGeneration((puzzle) => {
    start(screen, state, puzzle)
    location.hash = '#sudoku/game'
  })
  for (const button of document.querySelectorAll<HTMLElement>('[data-difficulty]')) {
    button.addEventListener('click', () => {
      if (mayReplace(state.game)) generate(button)
    })
  }

  screen.cells.forEach((button, cell) => {
    // Not every browser focuses a tapped button, and focus can move without a click.
    for (const type of ['click', 'focus']) {
      button.addEventListener(type, () => select(screen, state, cell))
    }
  })
  screen.digits.forEach((button, index) => {
    button.addEventListener('click', () => enter(screen, state, index + 1))
  })
  screen.erase.addEventListener('click', () => enter(screen, state, 0))
  screen.check.addEventListener('click', () => {
    if (!state.game) return
    check(state.game)
    saveAndRender(screen, state)
    // The check button is hidden now, so move the focus to its replacement.
    if (state.game.solved) screen.newGame.focus()
  })
  screen.page.addEventListener('keydown', (event) => handleKey(screen, state, event))

  return () => state.game !== undefined
}

/** Looks up the game page and fills in the cells and number buttons. */
function createScreen(): Screen {
  const page = find(document, '[data-page="sudoku-game"]')
  const board = find(page, '.board')
  const pad = find(page, '.pad')
  const erase = find<HTMLButtonElement>(pad, '[data-erase]')

  const cells = CELLS.map(() => createButton('cell'))
  board.replaceChildren(...cells)
  const digits = DIGITS.map((digit) => createButton('digit', String(digit)))
  pad.prepend(...digits)

  return {
    page,
    heading: find(page, 'h1'),
    cells,
    digits,
    erase,
    check: find(page, '[data-check]'),
    status: find(page, '[role="status"]'),
    newGame: find(page, '[data-new-game]'),
    resume: find(document, '[data-continue]'),
  }
}

/** Like querySelector, but for elements that index.html must have. */
function find<T extends HTMLElement = HTMLElement>(parent: ParentNode, selector: string): T {
  const element = parent.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

function createButton(className: string, text = ''): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.textContent = text
  return button
}

/** Asks before an unsolved game is replaced, unless it holds no entries that would be lost. */
function mayReplace(game: Game | undefined): boolean {
  if (!game || game.solved) return true
  const untouched = game.values.every((value, cell) => value === game.clues[cell])
  return untouched || confirm('Start a new game? The one in progress will be lost.')
}

/** Starts a game with a new puzzle and shows it, with no cell selected. */
function start(screen: Screen, state: State, puzzle: Puzzle): void {
  state.game = createGame(puzzle)
  state.selected = undefined
  saveGame(state.game)
  showGame(screen, state)
}

/** Puts a new or restored game on the game page. */
function showGame(screen: Screen, state: State): void {
  if (!state.game) return
  screen.heading.textContent = `${NAMES[state.game.difficulty]} Sudoku`
  render(screen, state)
}

/** To be called after every change of the game. */
function saveAndRender(screen: Screen, state: State): void {
  if (state.game) saveGame(state.game)
  render(screen, state)
}

function select(screen: Screen, state: State, cell: number): void {
  state.selected = cell
  render(screen, state)
}

/** Enters the number into the selected cell. The number it already holds clears it, like 0. */
function enter(screen: Screen, state: State, digit: number): void {
  const { game, selected } = state
  if (!game || selected === undefined) return
  setCell(game, selected, game.values[selected] === digit ? 0 : digit)
  saveAndRender(screen, state)
}

/** Keyboard control: arrow keys move the selection, 1-9 enter and 0 or the delete keys erase. */
function handleKey(screen: Screen, state: State, event: KeyboardEvent): void {
  // Leave shortcuts of the browser alone, such as zooming with Ctrl and 0.
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const step = ARROWS.get(event.key)
  if (step) {
    const [rows = 0, columns = 0] = step
    screen.cells[neighbour(state.selected, rows, columns)]?.focus()
  } else if (/^[1-9]$/.test(event.key)) {
    enter(screen, state, Number(event.key))
  } else if (['Backspace', 'Delete', '0'].includes(event.key)) {
    // Unlike the number keys, these clear a cell whatever it holds.
    if (state.game && state.selected !== undefined) setCell(state.game, state.selected, 0)
    saveAndRender(screen, state)
  } else {
    return
  }
  // The key was used here, so it must not also scroll the page.
  event.preventDefault()
}

/** The cell next to the given one, stopping at the edges. The first cell if none is selected. */
function neighbour(cell: number | undefined, rows: number, columns: number): number {
  if (cell === undefined) return 0
  const row = Math.min(Math.max(Math.floor(cell / 9) + rows, 0), 8)
  const column = Math.min(Math.max((cell % 9) + columns, 0), 8)
  return row * 9 + column
}

/** Brings the game page, and the link to it on the selection page, up to date with the state. */
function render(screen: Screen, state: State): void {
  const { game, selected } = state
  if (!game) return

  screen.cells.forEach((button, cell) => {
    renderCell(button, game, cell)
    button.ariaCurrent = cell === selected ? 'true' : null
    // Only one cell is reached with the Tab key, the arrow keys move from there.
    button.tabIndex = cell === (selected ?? 0) ? 0 : -1
  })
  for (const button of [...screen.digits, screen.erase]) button.disabled = game.solved
  screen.check.disabled = !isFull(game)
  screen.check.hidden = game.solved
  screen.newGame.hidden = !game.solved
  screen.resume.hidden = game.solved
  screen.resume.textContent = `Continue (${NAMES[game.difficulty]})`

  const message = statusOf(game)
  // Writing the same text again could announce it again.
  if (screen.status.textContent !== message) screen.status.textContent = message
}

/** Shows the content of one cell, and describes it for screen readers. */
function renderCell(button: HTMLButtonElement, game: Game, cell: number): void {
  const value = game.values[cell] ?? 0
  const clue = isClue(game, cell)
  const wrong = game.wrong.includes(cell)

  button.textContent = value === 0 ? '' : String(value)
  button.classList.toggle('clue', clue)
  button.classList.toggle('wrong', wrong)
  const kind = clue ? ', clue' : wrong ? ', wrong' : ''
  const position = `Row ${Math.floor(cell / 9) + 1}, column ${(cell % 9) + 1}`
  button.ariaLabel = `${position}: ${value || 'empty'}${kind}`
}

/** The result of the check, as long as it applies. */
function statusOf(game: Game): string {
  if (game.solved) return 'Solved! Well done.'
  const count = game.wrong.length
  if (count === 0) return ''
  return count === 1 ? '1 wrong number is marked.' : `${count} wrong numbers are marked.`
}

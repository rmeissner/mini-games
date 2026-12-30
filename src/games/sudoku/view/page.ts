// Connects the Sudoku pages of index.html with the game state.

import '../theme.css'
import './sudoku.css'
import { createButton, find } from '../../../dom'
import type { Page } from '../../../router'
import { DIGITS } from '../model/board'
import type { Game } from '../model/game'
import type { Puzzle } from '../model/puzzle'
import { formatTime } from '../model/timer'
import { createSession, type Session } from '../session'
import { type BoardView, createBoard, neighbour, positionOf } from './board'
import { createHintPanel, type HintPanel } from './hint'
import { createResultScreen, type ResultScreen } from './result'
import { createSelectionPage, NAMES, type SelectionPage } from './selection'

/** The addresses of the pages. */
const SELECTION_HASH = '#sudoku'
const GAME_HASH = '#sudoku/game'

/** How often the shown time is brought up to date, in milliseconds. */
const TICK = 200

/** The elements of the game page that change while playing. */
interface Screen {
  page: HTMLElement
  heading: HTMLElement
  time: HTMLElement
  board: BoardView
  digits: HTMLButtonElement[]
  erase: HTMLButtonElement
  notes: HTMLButtonElement
  undo: HTMLButtonElement
  hint: HTMLButtonElement
  hintPanel: HintPanel
  status: HTMLElement
  newGame: HTMLElement
  result: ResultScreen
  selection: SelectionPage
}

interface State {
  session: Session
  /** The interval that shows the time, set only while the time runs. */
  ticking?: number
}

/** Sets up the Sudoku pages and returns them for the router. */
export function setupSudoku(): Page[] {
  const screen = createScreen()
  const state: State = { session: createSession() }
  if (state.session.state.game) showGame(screen, state)
  showBestTimes(screen, state)
  setupResult(screen, state)

  // The route and the visibility of the app decide whether the time runs. A page can come back
  // from the back/forward cache without loading anew, which "pageshow" tells.
  for (const type of ['hashchange', 'pageshow']) {
    window.addEventListener(type, () => {
      syncResult(screen, state)
      updateTimer(screen, state)
      showBestTimes(screen, state)
    })
  }
  document.addEventListener('visibilitychange', () => updateTimer(screen, state))
  window.addEventListener('pagehide', () => updateTimer(screen, state, false))

  for (const button of screen.selection.buttons) {
    button.addEventListener('click', () => {
      if (!mayReplace(state.session.state.game)) return
      screen.selection.generate(button, (puzzle) => {
        start(screen, state, puzzle)
        location.hash = GAME_HASH
      })
    })
  }

  screen.board.cells.forEach((button, cell) => {
    // Not every browser focuses a tapped button, and focus can move without a click.
    for (const type of ['click', 'focus']) {
      button.addEventListener(type, () => select(screen, state, cell))
    }
  })
  screen.digits.forEach((button, index) => {
    button.addEventListener('click', () => enter(screen, state, index + 1))
  })
  screen.erase.addEventListener('click', () => eraseSelected(screen, state))
  screen.notes.addEventListener('click', () => toggleNoting(screen, state))
  screen.undo.addEventListener('click', () => undoLast(screen, state))
  screen.hint.addEventListener('click', () => showHint(screen, state))
  screen.hintPanel.showMistakes.addEventListener('click', () => showMistakes(screen, state))
  screen.hintPanel.undoMistakes.addEventListener('click', () => resetMistakes(screen, state))
  screen.hintPanel.closeButton.addEventListener('click', () => closeHint(screen, state))
  screen.page.addEventListener('keydown', (event) => handleKey(screen, state, event))

  // Without a game, e.g. after reloading a solved one, the player goes on to where one is started.
  const fallback = { hash: SELECTION_HASH, needed: () => state.session.state.game === undefined }
  return [
    { hash: SELECTION_HASH, name: 'sudoku' },
    { hash: GAME_HASH, name: 'sudoku-game', fallback },
  ]
}

/** Connects the buttons of the result screen, and opens it if the restored game calls for it. */
function setupResult(screen: Screen, state: State): void {
  const { dialog, undo } = screen.result
  undo.addEventListener('click', () => {
    resetMistakes(screen, state)
    dialog.close()
  })
  // Every way of closing ends here, including Escape and the back gesture of Android.
  dialog.addEventListener('close', () => {
    updateTimer(screen, state)
    // Back to the board, so that the keys work. Not if the dialog closed because the page was left.
    const { game, selected } = state.session.state
    const cell = selected ?? game?.wrong[0] ?? 0
    if (location.hash === GAME_HASH) screen.board.cells[cell]?.focus()
  })
  syncResult(screen, state)
}

/**
 * Keeps the result screen with the game page: closes it anywhere else, and opens it on the page for
 * a full board with mistakes, e.g. after a restart. This runs before the router shows the page, so
 * it goes by the address.
 */
function syncResult(screen: Screen, state: State): void {
  const { game } = state.session.state
  if (location.hash !== GAME_HASH) screen.result.dialog.close()
  else if (game && game.wrong.length > 0 && !game.values.includes(0)) showResult(screen, state)
}

/** Opens the result screen with the outcome of the final check. The time pauses while it is open. */
function showResult(screen: Screen, state: State): void {
  const { game, newBest, previousBest } = state.session.state
  if (!game || screen.result.dialog.open) return
  screen.result.show({
    solved: game.solved,
    mistakes: game.wrong.length,
    time: state.session.time(),
    // A new best time is saved by now, so the one before it was noted down.
    best: newBest ? previousBest : state.session.bestTimes()[game.difficulty],
    newBest: newBest === true,
    counts: game.timed,
    // A game saved before there was undo may have nothing to take back.
    canUndo: game.history.length > 0,
  })
  updateTimer(screen, state)
}

/** Looks up the game page and fills in the cells and number buttons. */
function createScreen(): Screen {
  const page = find(document, '[data-page="sudoku-game"]')
  const pad = find(page, '.pad')
  const erase = find<HTMLButtonElement>(pad, '[data-erase]')

  const digits = DIGITS.map((digit) => createButton('digit', String(digit)))
  pad.prepend(...digits)

  return {
    page,
    heading: find(page, 'h1'),
    time: find(page, '[role="timer"]'),
    board: createBoard(find(page, '.board')),
    digits,
    erase,
    notes: find(page, '[data-notes]'),
    undo: find(page, '[data-undo]'),
    hint: find(page, '[data-hint]'),
    hintPanel: createHintPanel(find(page, '.hint')),
    status: find(page, '.controls p'),
    newGame: find(page, '[data-new-game]'),
    result: createResultScreen(find<HTMLDialogElement>(document, '.result')),
    selection: createSelectionPage(find(document, '[data-page="sudoku"]')),
  }
}

/** Asks before an unsolved game is replaced, unless it holds no entries that would be lost. */
function mayReplace(game: Game | undefined): boolean {
  if (!game || game.solved) return true
  const untouched = game.values.every(
    (value, cell) => value === game.clues[cell] && game.notes[cell] === 0,
  )
  return untouched || confirm('Start a new game? The one in progress will be lost.')
}

/** Starts a game with a new puzzle and shows it. */
function start(screen: Screen, state: State, puzzle: Puzzle): void {
  state.session.start(puzzle)
  showGame(screen, state)
}

/** Puts a new or restored game on the game page. */
function showGame(screen: Screen, state: State): void {
  const { game } = state.session.state
  if (!game) return
  screen.heading.textContent = `${NAMES[game.difficulty]} Sudoku`
  // The result of a replaced game no longer applies.
  screen.result.dialog.close()
  screen.hintPanel.close()
  render(screen, state)
  updateTimer(screen, state)
}

/** Whether the player has the game in front of them. */
function isPlaying(screen: Screen): boolean {
  return !screen.result.dialog.open && !document.hidden && location.hash === GAME_HASH
}

/** Tells the session whether the player is playing, and shows the time while it runs. */
function updateTimer(screen: Screen, state: State, active = isPlaying(screen)): void {
  const running = state.session.setActive(active)
  if (running === (state.ticking !== undefined)) return
  if (running) {
    state.ticking = window.setInterval(() => tick(screen, state), TICK)
  } else {
    clearInterval(state.ticking)
    state.ticking = undefined
    showTime(screen, state)
  }
}

function tick(screen: Screen, state: State): void {
  showTime(screen, state)
  state.session.saveNowAndThen()
}

function showTime(screen: Screen, state: State): void {
  const text = formatTime(state.session.time())
  if (screen.time.textContent !== text) screen.time.textContent = text
}

function showBestTimes(screen: Screen, state: State): void {
  screen.selection.showBestTimes(state.session.bestTimes())
}

/** To be called after a change of the board. */
function renderChange(screen: Screen, state: State): void {
  render(screen, state)
  closeHint(screen, state)
}

/**
 * Shows the next number and how to find it, and selects its cell. If there are mistakes, offers to
 * show them, or to undo them once they are marked.
 */
function showHint(screen: Screen, state: State): void {
  const advice = state.session.showHint()
  if (!advice) return
  const { hint, mistakes, offerShowMistakes, offerUndoMistakes } = advice
  let title = 'No hint found'
  if (hint) title = `${positionOf(hint.cell)} is ${hint.digit}`
  else if (mistakes === 1) title = '1 number is wrong. Correct it first.'
  else if (mistakes > 1) title = `${mistakes} numbers are wrong. Correct them first.`

  screen.hintPanel.show({
    title,
    deductions: hint?.deductions ?? [],
    offerShowMistakes,
    offerUndoMistakes,
  })

  if (hint) render(screen, state)
  screen.hintPanel.closeButton.focus()
}

/** Marks all wrong numbers until the next change, and offers to undo them. */
function showMistakes(screen: Screen, state: State): void {
  if (!state.session.showMistakes()) return
  render(screen, state)
  showHint(screen, state)
}

/** Goes back to the latest board without a wrong number. */
function resetMistakes(screen: Screen, state: State): void {
  if (state.session.undoMistakes()) renderChange(screen, state)
}

/** Brings the controls back, and the focus to the board so that the keys work. */
function closeHint(screen: Screen, state: State): void {
  if (!screen.hintPanel.isOpen()) return
  screen.hintPanel.close()
  screen.board.cells[state.session.state.selected ?? 0]?.focus()
}

function select(screen: Screen, state: State, cell: number): void {
  state.session.select(cell)
  render(screen, state)
}

/** Enters or notes the number. Filling the last cell right solves the game. */
function enter(screen: Screen, state: State, digit: number): void {
  const entry = state.session.enter(digit)
  if (entry === 'ignored') return
  if (state.session.state.game?.solved) {
    // The time has stopped, and there may be a new best time.
    updateTimer(screen, state)
    showBestTimes(screen, state)
  }
  renderChange(screen, state)
  if (entry === 'checked') showResult(screen, state)
}

function eraseSelected(screen: Screen, state: State): void {
  if (state.session.erase()) renderChange(screen, state)
}

function toggleNoting(screen: Screen, state: State): void {
  if (state.session.toggleNoting()) render(screen, state)
}

function undoLast(screen: Screen, state: State): void {
  const focused = document.activeElement === screen.undo
  if (!state.session.undo()) return
  renderChange(screen, state)
  // A disabled button loses the focus, and with it the keys would stop working.
  if (focused && screen.undo.disabled) screen.notes.focus()
}

/**
 * Keyboard control: arrow keys move the selection, 1-9 enter or note, 0 and the delete keys erase,
 * N switches the notes mode and Ctrl or Cmd with Z undoes.
 */
function handleKey(screen: Screen, state: State, event: KeyboardEvent): void {
  if (event.altKey) return
  const target = neighbour(state.session.state.selected, event.key)
  if (event.ctrlKey || event.metaKey) {
    // Leave other shortcuts of the browser alone, such as zooming with Ctrl and 0.
    if (event.shiftKey || event.key.toLowerCase() !== 'z') return
    undoLast(screen, state)
  } else if (target !== undefined) {
    screen.board.cells[target]?.focus()
  } else if (/^[1-9]$/.test(event.key)) {
    enter(screen, state, Number(event.key))
  } else if (['Backspace', 'Delete', '0'].includes(event.key)) {
    eraseSelected(screen, state)
  } else if (event.key.toLowerCase() === 'n') {
    toggleNoting(screen, state)
  } else {
    return
  }
  // The key was used here, so it must not also scroll the page.
  event.preventDefault()
}

/** Brings the game page, and the link to it on the selection page, up to date with the state. */
function render(screen: Screen, state: State): void {
  const { game, selected, noting, newBest } = state.session.state
  if (!game) return

  const marked = state.session.markedCells()
  screen.board.render(game, selected, marked)
  for (const button of [...screen.digits, screen.erase, screen.notes]) {
    button.disabled = game.solved
  }
  screen.notes.ariaPressed = String(noting)
  screen.undo.disabled = game.history.length === 0
  // They share their place.
  screen.hint.hidden = game.solved
  screen.newGame.hidden = !game.solved
  screen.selection.showContinue(game)

  showTime(screen, state)
  const message = statusOf(game, marked.length, newBest)
  // Writing the same text again could announce it again.
  if (screen.status.textContent !== message) screen.status.textContent = message
}

/** That the game is solved, or how many wrong numbers are marked. */
function statusOf(game: Game, count: number, newBest?: boolean): string {
  if (game.solved) {
    return `Solved in ${formatTime(game.time)}.${newBest ? ' New best time!' : ''}`
  }
  if (count === 0) return ''
  return count === 1 ? '1 wrong number is marked.' : `${count} wrong numbers are marked.`
}

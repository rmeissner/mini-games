// Connects the Sudoku pages of index.html with the game state.

import '../theme.css'
import './sudoku.css'
import { createButton, find } from '../../../dom'
import type { Page } from '../../../router'
import { DIGITS } from '../model/board'
import {
  createGame,
  erase,
  type Game,
  markHelped,
  mistakesOf,
  setCell,
  setTime,
  toggleNote,
  undo,
  undoMistakes,
} from '../model/game'
import { hintFor } from '../model/hint'
import type { Puzzle } from '../model/puzzle'
import { loadBestTimes, loadGame, saveBestTime, saveGame } from '../model/storage'
import { createTimer, formatTime, type Timer } from '../model/timer'
import { type BoardView, createBoard, neighbour, positionOf } from './board'
import { createHintPanel, type HintPanel } from './hint'
import { createResultScreen, type ResultScreen } from './result'
import { createSelectionPage, NAMES, type SelectionPage } from './selection'

/** The addresses of the pages. */
const SELECTION_HASH = '#sudoku'
const GAME_HASH = '#sudoku/game'

/** How often the shown time is brought up to date, in milliseconds. */
const TICK = 200
/** How much time played may be lost if the app is killed without notice, in milliseconds. */
const SAVE_EVERY = 5000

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
  game?: Game
  selected?: number
  /** Whether numbers are noted as possible instead of entered. */
  noting?: boolean
  /** Whether the player asked to see the mistakes. Lasts until the next change. */
  showMistakes?: boolean
  /** Counts the time of the game. */
  timer: Timer
  /** The interval that shows the time, set only while the timer runs. */
  ticking?: number
  /** Whether solving the game set a new best time. */
  newBest?: boolean
  /** The best time that was there before the game was solved. */
  previousBest?: number
}

/** Sets up the Sudoku pages and returns them for the router. */
export function setupSudoku(): Page[] {
  const screen = createScreen()
  const state: State = { game: loadGame(), timer: createTimer(0) }
  if (state.game) showGame(screen, state)
  screen.selection.showBestTimes()
  setupResult(screen, state)

  // The route and the visibility of the app decide whether the time runs. A page can come back
  // from the back/forward cache without loading anew, which "pageshow" tells.
  for (const type of ['hashchange', 'pageshow']) {
    window.addEventListener(type, () => {
      syncResult(screen, state)
      updateTimer(screen, state)
      screen.selection.showBestTimes()
    })
  }
  document.addEventListener('visibilitychange', () => updateTimer(screen, state))
  window.addEventListener('pagehide', () => updateTimer(screen, state, false))

  for (const button of screen.selection.buttons) {
    button.addEventListener('click', () => {
      if (!mayReplace(state.game)) return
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
  const fallback = { hash: SELECTION_HASH, needed: () => state.game === undefined }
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
    const cell = state.selected ?? state.game?.wrong[0] ?? 0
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
  const { game } = state
  if (location.hash !== GAME_HASH) screen.result.dialog.close()
  else if (game && game.wrong.length > 0 && !game.values.includes(0)) showResult(screen, state)
}

/** Opens the result screen with the outcome of the final check. The time pauses while it is open. */
function showResult(screen: Screen, state: State): void {
  const { game } = state
  if (!game || screen.result.dialog.open) return
  screen.result.show({
    solved: game.solved,
    mistakes: game.wrong.length,
    time: state.timer.time(),
    // A new best time is saved by now, so the one before it was noted down.
    best: state.newBest ? state.previousBest : loadBestTimes()[game.difficulty],
    newBest: state.newBest === true,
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

/** Starts a game with a new puzzle and shows it, with no cell selected. */
function start(screen: Screen, state: State, puzzle: Puzzle): void {
  state.game = createGame(puzzle)
  state.selected = undefined
  state.noting = false
  saveGame(state.game)
  showGame(screen, state)
}

/** Puts a new or restored game on the game page. */
function showGame(screen: Screen, state: State): void {
  if (!state.game) return
  screen.heading.textContent = `${NAMES[state.game.difficulty]} Sudoku`
  // The timer of a game that was replaced must not go on.
  clearInterval(state.ticking)
  state.ticking = undefined
  state.timer = createTimer(state.game.time)
  state.newBest = false
  state.showMistakes = false
  // The result of a replaced game no longer applies.
  screen.result.dialog.close()
  screen.hintPanel.close()
  render(screen, state)
  updateTimer(screen, state)
}

/** Whether the player has the unsolved game in front of them. */
function isPlaying(screen: Screen, state: State): boolean {
  if (!state.game || state.game.solved || screen.result.dialog.open) return false
  return !document.hidden && location.hash === GAME_HASH
}

/** Starts or pauses the timer. Pausing saves the time, as the app may be closed next. */
function updateTimer(screen: Screen, state: State, running = isPlaying(screen, state)): void {
  if (running === (state.ticking !== undefined)) return
  state.timer.setRunning(running)
  if (running) {
    state.ticking = window.setInterval(() => tick(screen, state), TICK)
  } else {
    clearInterval(state.ticking)
    state.ticking = undefined
    saveProgress(state)
    showTime(screen, state)
  }
}

/** Shows the running time, and saves it now and then. */
function tick(screen: Screen, state: State): void {
  showTime(screen, state)
  if (state.game && state.timer.time() - state.game.time >= SAVE_EVERY) saveProgress(state)
}

function showTime(screen: Screen, state: State): void {
  const text = formatTime(state.timer.time())
  if (screen.time.textContent !== text) screen.time.textContent = text
}

/** Saves the game with the time played up to now. */
function saveProgress(state: State): void {
  if (!state.game) return
  setTime(state.game, Math.floor(state.timer.time()))
  saveGame(state.game)
}

/** Stops the time of a solved game and records it, if it can be a best time. */
function finish(screen: Screen, state: State): void {
  updateTimer(screen, state)
  saveProgress(state)
  if (!state.game?.timed) return
  state.previousBest = loadBestTimes()[state.game.difficulty]
  state.newBest = saveBestTime(state.game.difficulty, state.game.time)
  screen.selection.showBestTimes()
}

/** To be called after every change of the game. */
function saveAndRender(screen: Screen, state: State): void {
  state.showMistakes = false
  saveProgress(state)
  render(screen, state)
  closeHint(screen, state)
}

/**
 * Shows the next number and how to find it, and selects its cell. If there are mistakes, offers to
 * show them, or to undo them once they are marked.
 */
function showHint(screen: Screen, state: State): void {
  const { game } = state
  if (!game) return
  const mistakes = mistakesOf(game).length
  // With a wrong number on the board, the solver would come to wrong conclusions.
  const hint = mistakes === 0 ? hintFor(game.values) : undefined
  let title = 'No hint found'
  if (hint) title = `${positionOf(hint.cell)} is ${hint.digit}`
  else if (mistakes === 1) title = '1 number is wrong. Correct it first.'
  else if (mistakes > 1) title = `${mistakes} numbers are wrong. Correct them first.`

  const allMarked = markedCells(state, game).length === mistakes
  screen.hintPanel.show({
    title,
    deductions: hint?.deductions ?? [],
    offerShowMistakes: mistakes > 0 && !allMarked,
    // A game saved before there was undo may have nothing to take back.
    offerUndoMistakes: mistakes > 0 && allMarked && game.history.length > 0,
  })

  if (hint) {
    markHelped(game)
    saveProgress(state)
    select(screen, state, hint.cell)
  }
  screen.hintPanel.closeButton.focus()
}

/** Marks all wrong numbers until the next change, and offers to undo them. */
function showMistakes(screen: Screen, state: State): void {
  if (!state.game) return
  state.showMistakes = true
  // This is help, like a hint.
  markHelped(state.game)
  saveProgress(state)
  render(screen, state)
  showHint(screen, state)
}

/** Goes back to the latest board without a wrong number. */
function resetMistakes(screen: Screen, state: State): void {
  if (!state.game) return
  undoMistakes(state.game)
  saveAndRender(screen, state)
}

/** The wrong cells to mark: those found by the last final check, or all if the player asked. */
function markedCells(state: State, game: Game): readonly number[] {
  return state.showMistakes ? mistakesOf(game) : game.wrong
}

/** Brings the controls back, and the focus to the board so that the keys work. */
function closeHint(screen: Screen, state: State): void {
  if (!screen.hintPanel.isOpen()) return
  screen.hintPanel.close()
  screen.board.cells[state.selected ?? 0]?.focus()
}

function select(screen: Screen, state: State, cell: number): void {
  state.selected = cell
  render(screen, state)
}

/**
 * Enters the number into the selected cell, or toggles it as a note in notes mode. Entering the
 * number that the cell already holds clears it. Filling the last cell right solves the game.
 */
function enter(screen: Screen, state: State, digit: number): void {
  const { game, selected } = state
  if (!game || game.solved || selected === undefined) return
  const before = game.values[selected]
  if (state.noting) toggleNote(game, selected, digit)
  else setCell(game, selected, game.values[selected] === digit ? 0 : digit)
  if (game.solved) finish(screen, state)
  saveAndRender(screen, state)
  // The final check ran if this filled the board. A tap on a clue, say, changes nothing.
  if (game.values[selected] !== before && !game.values.includes(0)) showResult(screen, state)
}

function eraseSelected(screen: Screen, state: State): void {
  if (!state.game || state.selected === undefined) return
  erase(state.game, state.selected)
  saveAndRender(screen, state)
}

function toggleNoting(screen: Screen, state: State): void {
  if (state.game?.solved) return
  state.noting = !state.noting
  render(screen, state)
}

function undoLast(screen: Screen, state: State): void {
  if (!state.game) return
  const focused = document.activeElement === screen.undo
  undo(state.game)
  saveAndRender(screen, state)
  // A disabled button loses the focus, and with it the keys would stop working.
  if (focused && screen.undo.disabled) screen.notes.focus()
}

/**
 * Keyboard control: arrow keys move the selection, 1-9 enter or note, 0 and the delete keys erase,
 * N switches the notes mode and Ctrl or Cmd with Z undoes.
 */
function handleKey(screen: Screen, state: State, event: KeyboardEvent): void {
  if (event.altKey) return
  const target = neighbour(state.selected, event.key)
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
  const { game, selected } = state
  if (!game) return

  const marked = markedCells(state, game)
  screen.board.render(game, selected, marked)
  for (const button of [...screen.digits, screen.erase, screen.notes]) {
    button.disabled = game.solved
  }
  screen.notes.ariaPressed = String(state.noting === true)
  screen.undo.disabled = game.history.length === 0
  // They share their place.
  screen.hint.hidden = game.solved
  screen.newGame.hidden = !game.solved
  screen.selection.showContinue(game)

  showTime(screen, state)
  const message = statusOf(game, marked.length, state.newBest)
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

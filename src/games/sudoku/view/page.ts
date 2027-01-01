// Connects the Sudoku pages of index.html with the game state.

import '../theme.css'
import './sudoku.css'
import { createButton, find, onLongPress } from '../../../dom'
import type { Page } from '../../../router'
import { DIGITS } from '../model/board'
import { canCheck, type Game, hasNotes, hasNumbers } from '../model/game'
import { formatTime } from '../model/timer'
import { createSession, type Session, type SessionState } from '../session'
import { type BoardView, createBoard, neighbour } from './board'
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
  /** Uses a free check, or else gives a hint. */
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
  const session = createSession({
    confirmHelp: () => confirm('Get help? This game will no longer count for the best time.'),
    onChange: () => render(screen, state),
  })
  const state: State = { session }

  // The route and the visibility of the app decide whether the time runs. A page can come back
  // from the back/forward cache without loading anew, which "pageshow" tells.
  for (const type of ['hashchange', 'pageshow']) {
    window.addEventListener(type, () => followAddress(session))
  }
  document.addEventListener('visibilitychange', () => session.setActive(isPlaying()))
  window.addEventListener('pagehide', () => session.setActive(false))

  for (const button of screen.selection.buttons) {
    button.addEventListener('click', () => {
      if (!mayReplace(session.state.game)) return
      screen.selection.generate(button, (puzzle) => {
        session.start(puzzle)
        location.hash = GAME_HASH
      })
    })
  }

  screen.board.cells.forEach((button, cell) => {
    // Not every browser focuses a tapped button, and focus can move without a click.
    for (const type of ['click', 'focus']) {
      button.addEventListener(type, () => session.select(cell))
    }
  })
  screen.digits.forEach((button, index) => {
    button.addEventListener('click', () => session.enter(index + 1))
  })
  screen.erase.addEventListener('click', () => session.erase())
  onLongPress(screen.erase, () => {
    if (mayClear(session.state)) session.clear()
  })
  screen.notes.addEventListener('click', () => session.toggleNoting())
  screen.undo.addEventListener('click', () => undoLast(screen, session))
  screen.hint.addEventListener('click', () => {
    const { game } = session.state
    if (game && canCheck(game)) session.check()
    else session.showHint()
    screen.hintPanel.closeButton.focus()
  })
  screen.hintPanel.showMistakes.addEventListener('click', () => {
    session.showMistakes()
    screen.hintPanel.closeButton.focus()
  })
  screen.hintPanel.undoMistakes.addEventListener('click', () => session.undoMistakes())
  screen.hintPanel.closeButton.addEventListener('click', () => session.closeHint())
  screen.hintPanel.back.addEventListener('click', () => moveStep(screen, session, -1))
  screen.hintPanel.forward.addEventListener('click', () => moveStep(screen, session, 1))
  screen.page.addEventListener('keydown', (event) => handleKey(screen, session, event))
  setupResult(screen, session)
  // Draws the saved game, and opens the result screen if it calls for it.
  followAddress(session)

  // Without a game, e.g. after reloading a solved one, the player goes on to where one is started.
  const fallback = { hash: SELECTION_HASH, needed: () => session.state.game === undefined }
  return [
    { hash: SELECTION_HASH, name: 'sudoku' },
    { hash: GAME_HASH, name: 'sudoku-game', fallback },
  ]
}

/** Connects the buttons of the result screen. */
function setupResult(screen: Screen, session: Session): void {
  const { dialog, undo } = screen.result
  undo.addEventListener('click', () => session.undoMistakes())
  // Every way of closing ends here, including Escape and the back gesture of Android.
  dialog.addEventListener('close', () => {
    session.closeResult()
    // Back to the board, so that the keys work. Not if the dialog closed because the page was left.
    const { game, selected } = session.state
    const cell = selected ?? game?.wrong[0] ?? 0
    if (location.hash === GAME_HASH) screen.board.cells[cell]?.focus()
  })
}

/**
 * Keeps the result screen with the game page: closes it anywhere else, and opens it on the page for
 * a full board with mistakes, e.g. after a restart. This runs before the router shows the page, so
 * it goes by the address. The order keeps the time from running in between.
 */
function followAddress(session: Session): void {
  const onGamePage = location.hash === GAME_HASH
  if (onGamePage) session.reopenResult()
  session.setActive(isPlaying())
  if (!onGamePage) session.closeResult()
}

/** Whether the player has the game in front of them. */
function isPlaying(): boolean {
  return !document.hidden && location.hash === GAME_HASH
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
  // Notes are there from the start, so only a change tells that the player made some. A game saved
  // before there was undo can have entries without one.
  const untouched =
    game.history.length === 0 && game.values.every((value, cell) => value === game.clues[cell])
  return untouched || confirm('Start a new game? The one in progress will be lost.')
}

/** Asks before all notes or all numbers are removed, if there are any. */
function mayClear({ game, noting }: SessionState): boolean {
  if (!game || !(noting ? hasNotes(game) : hasNumbers(game))) return false
  return confirm(noting ? 'Remove all notes?' : 'Remove all numbers you entered?')
}

/** The shown time is brought up to date regularly while the time runs. */
function startOrStopTicking(screen: Screen, state: State): void {
  const { running } = state.session.state
  if (running === (state.ticking !== undefined)) return
  if (running) {
    state.ticking = window.setInterval(() => tick(screen, state), TICK)
  } else {
    clearInterval(state.ticking)
    state.ticking = undefined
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

function undoLast(screen: Screen, session: Session): void {
  const focused = document.activeElement === screen.undo
  session.undo()
  // A disabled button loses the focus, and with it the keys would stop working.
  if (focused && screen.undo.disabled) screen.notes.focus()
}

/** Goes to the next step of the hint with 1, or to the previous one with -1. */
function moveStep(screen: Screen, session: Session, by: number): void {
  const { back, forward, closeButton } = screen.hintPanel
  session.showStep((session.state.hint?.step ?? 0) + by)
  // The first and the last step disable a button, which would lose the focus.
  if ((by < 0 ? back : forward).disabled) closeButton.focus()
}

/**
 * Keyboard control: arrow keys move the selection, 1-9 enter or note, 0 and the delete keys erase,
 * N switches the notes mode and Ctrl or Cmd with Z undoes.
 */
function handleKey(screen: Screen, session: Session, event: KeyboardEvent): void {
  if (event.altKey) return
  const target = neighbour(session.state.selected, event.key)
  if (event.ctrlKey || event.metaKey) {
    // Leave other shortcuts of the browser alone, such as zooming with Ctrl and 0.
    if (event.shiftKey || event.key.toLowerCase() !== 'z') return
    undoLast(screen, session)
  } else if (target !== undefined) {
    screen.board.cells[target]?.focus()
  } else if (/^[1-9]$/.test(event.key)) {
    session.enter(Number(event.key))
  } else if (['Backspace', 'Delete', '0'].includes(event.key)) {
    session.erase()
  } else if (event.key.toLowerCase() === 'n') {
    session.toggleNoting()
  } else {
    return
  }
  // The key was used here, so it must not also scroll the page.
  event.preventDefault()
}

/** Draws everything from the state of the session. */
function render(screen: Screen, state: State): void {
  const { session } = state
  const { game, selected, noting, newBest, hint } = session.state
  screen.selection.showBestTimes(session.bestTimes())
  if (!game) return

  screen.heading.textContent = `${NAMES[game.difficulty]} Sudoku`
  const marked = session.markedCells()
  screen.board.render(game, selected, marked, hint?.next?.steps[hint.step])
  for (const button of [...screen.digits, screen.erase, screen.notes]) {
    button.disabled = game.solved
  }
  screen.notes.ariaPressed = String(noting)
  screen.undo.disabled = game.history.length === 0
  // They share their place.
  screen.hint.hidden = game.solved
  screen.hint.textContent = canCheck(game) ? `Check (${game.checksLeft})` : 'Hint'
  screen.newGame.hidden = !game.solved
  screen.selection.showContinue(game)

  showTime(screen, state)
  const message = statusOf(game, marked.length, newBest)
  // Writing the same text again could announce it again.
  if (screen.status.textContent !== message) screen.status.textContent = message

  // A closed hint gives the focus back to the board, so that the keys work. After a new game the
  // page is still hidden, so nothing takes the focus. This comes before the result screen opens,
  // which returns the focus to where it was.
  if (screen.hintPanel.render(hint)) screen.board.cells[selected ?? 0]?.focus()
  screen.result.render(session.state.result)
  startOrStopTicking(screen, state)
}

/** That the game is solved, or how many wrong numbers are marked. */
function statusOf(game: Game, count: number, newBest?: boolean): string {
  if (game.solved) {
    return `Solved in ${formatTime(game.time)}.${newBest ? ' New best time!' : ''}`
  }
  if (count === 0) return ''
  return count === 1 ? '1 wrong number is marked.' : `${count} wrong numbers are marked.`
}

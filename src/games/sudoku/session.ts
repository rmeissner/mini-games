// The state of play, and one function for each thing the player can do. The view calls these and
// only reads the state, so the rules of playing can be tested without a page. The time played and
// saving are handled here too.

import * as rules from './model/game'
import { type Hint, hintFor } from './model/hint'
import type { Puzzle } from './model/puzzle'
import { type BestTimes, loadBestTimes, loadGame, saveBestTime, saveGame } from './model/storage'
import { createTimer } from './model/timer'

export type { BestTimes }

/** How much time played may be lost if the app is killed without notice, in milliseconds. */
const SAVE_EVERY = 5000

export interface SessionState {
  readonly game?: rules.Game
  readonly selected?: number
  /** Whether numbers are noted as possible instead of entered. */
  readonly noting: boolean
  /** Whether the player asked to see the mistakes. Lasts until the next change. */
  readonly mistakesShown: boolean
  /** Whether solving the game set a new best time. */
  readonly newBest?: boolean
  /** The best time that was there before the game was solved. */
  readonly previousBest?: number
  /** What the hint says, while it is open. */
  readonly hint?: Advice
  /** The outcome of the final check, while the result screen is open. */
  readonly result?: Outcome
  /** Whether the time runs. */
  readonly running: boolean
}

/** What there is to say when the player asks for a hint or uses a free check. */
export interface Advice {
  /** The next number. Not given by a check, while there are mistakes, or if none is found. */
  readonly next?: Hint
  /** Whether this is the outcome of a free check. */
  readonly isCheck: boolean
  /** The step of `next` that is shown, counted from 0. */
  readonly step: number
  readonly mistakes: number
  readonly offerShowMistakes: boolean
  readonly offerUndoMistakes: boolean
}

/** The outcome of a final check, with all times in milliseconds. */
export interface Outcome {
  readonly solved: boolean
  /** The number of wrong numbers. */
  readonly mistakes: number
  readonly time: number
  /** The best time of the difficulty before this game, if there is one. */
  readonly best?: number
  readonly newBest: boolean
  /** Whether the time can be a best time. */
  readonly counts: boolean
  /** Whether there are changes to undo. */
  readonly canUndo: boolean
}

export interface Session {
  readonly state: SessionState
  /** The wrong cells to mark: those found by the last final check, or all if the player asked. */
  markedCells(): readonly number[]
  /** Starts a game with a new puzzle. */
  start(puzzle: Puzzle): void
  select(cell: number): void
  /**
   * Enters the number into the selected cell, or toggles it as a note in notes mode. Entering the
   * number that the cell already holds clears it.
   */
  enter(digit: number): void
  erase(): void
  /** Removes all notes in notes mode, or else all entered numbers. */
  clear(): void
  toggleNoting(): void
  undo(): void
  /** Uses a free check, if one can be used now, and tells how many numbers are wrong. */
  check(): void
  /**
   * Opens the hint, if the player agrees to get help. If a number can be given, it begins with the
   * first step that leads there.
   */
  showHint(): void
  /** Shows another step of the open hint. The last one gives the number and selects its cell. */
  showStep(step: number): void
  closeHint(): void
  /** Marks all wrong numbers until the next change, if the player agrees to get help. */
  showMistakes(): void
  undoMistakes(): void
  /** Opens the result screen again, if the board is full and has mistakes. */
  reopenResult(): void
  closeResult(): void
  /**
   * To be told whether the player has the game in front of them. The time runs only then, only for
   * an unsolved game, and not while the result screen is open.
   */
  setActive(active: boolean): void
  /** The time played in milliseconds. */
  time(): number
  /** To be called regularly while the time runs. Saves if the last save is a while ago. */
  saveNowAndThen(): void
  bestTimes(): BestTimes
}

export interface SessionOptions {
  /** The clock of the time played, in milliseconds. */
  now?: () => number
  /**
   * Asks the player before help ends the chance of a best time, so at most until they agree once
   * in a game. Returns whether they agree. Without it, help is given at once.
   */
  confirmHelp?: () => boolean
  /** Called after each action, as the state may have changed. */
  onChange?: () => void
}

/** Continues the saved game, if there is one. */
export function createSession({ now, confirmHelp, onChange }: SessionOptions = {}): Session {
  const state: { -readonly [Field in keyof SessionState]: SessionState[Field] } = {
    game: loadGame(),
    noting: false,
    mistakesShown: false,
    running: false,
  }
  let timer = createTimer(state.game?.time ?? 0, now)
  let active = false

  function markedCells(): readonly number[] {
    const { game, mistakesShown } = state
    if (!game) return []
    return mistakesShown ? rules.mistakesOf(game) : game.wrong
  }

  function start(puzzle: Puzzle): void {
    state.game = rules.createGame(puzzle)
    state.selected = undefined
    state.noting = false
    state.newBest = undefined
    state.result = undefined
    boardChanged()
    timer = createTimer(0, now)
    startOrStopTimer()
    save()
  }

  function select(cell: number): void {
    if (state.game) state.selected = cell
  }

  function enter(digit: number): void {
    const { game, selected } = state
    if (!game || game.solved || selected === undefined) return
    const before = game.values[selected]
    if (state.noting) rules.toggleNote(game, selected, digit)
    else rules.setCell(game, selected, before === digit ? 0 : digit)
    boardChanged()
    // Solving stops the time, which is saved before the best time is recorded.
    startOrStopTimer()
    save()
    if (game.solved) recordBestTime(game)
    // The final check ran if this filled the board. A tap on a clue, say, changes nothing.
    if (game.values[selected] !== before && !game.values.includes(0)) openResult(game)
  }

  function erase(): void {
    const { game, selected } = state
    if (!game || selected === undefined) return
    rules.erase(game, selected)
    boardChanged()
    save()
  }

  function clear(): void {
    if (!state.game) return
    if (state.noting) rules.clearNotes(state.game)
    else rules.clearNumbers(state.game)
    boardChanged()
    save()
  }

  function toggleNoting(): void {
    if (state.game && !state.game.solved) state.noting = !state.noting
  }

  function undo(): void {
    if (!state.game) return
    rules.undo(state.game)
    boardChanged()
    save()
  }

  /** What was shown about the board before a change no longer applies. */
  function boardChanged(): void {
    state.mistakesShown = false
    state.hint = undefined
  }

  function check(): void {
    const { game } = state
    if (!game || !rules.canCheck(game)) return
    rules.useCheck(game)
    save()
    openHint(game, { isCheck: true })
  }

  function showHint(): void {
    const { game } = state
    if (!game) return
    const mistakes = rules.mistakesOf(game).length
    // That there are mistakes is no news after a check. Without one, the question always comes, as
    // it would otherwise tell that there are none.
    const isKnown = game.checked && mistakes > 0
    if (!isKnown && !mayHelp(game)) return
    // With a wrong number on the board, the solver would come to wrong conclusions.
    const next = mistakes === 0 ? hintFor(game.values) : undefined
    openHint(game, { next, isCheck: false })
  }

  /** Whether the player gets help, which the game then remembers. */
  function mayHelp(game: rules.Game): boolean {
    if (!game.timed) return true
    if (confirmHelp && !confirmHelp()) return false
    rules.markHelped(game)
    save()
    return true
  }

  function openHint(game: rules.Game, { next, isCheck }: Pick<Advice, 'next' | 'isCheck'>): void {
    const mistakes = rules.mistakesOf(game).length
    const allMarked = markedCells().length === mistakes
    state.hint = {
      next,
      isCheck,
      step: 0,
      mistakes,
      offerShowMistakes: mistakes > 0 && !allMarked,
      // A game saved before there was undo may have nothing to take back.
      offerUndoMistakes: mistakes > 0 && allMarked && game.history.length > 0,
    }
    showStep(0)
  }

  function showStep(step: number): void {
    const next = state.hint?.next
    if (!state.hint || !next?.steps[step]) return
    state.hint = { ...state.hint, step }
    // Selecting the cell any earlier would give it away.
    if (step === next.steps.length - 1) state.selected = next.cell
  }

  function closeHint(): void {
    state.hint = undefined
  }

  function showMistakes(): void {
    const { game, hint } = state
    if (!game || !mayHelp(game)) return
    state.mistakesShown = true
    // An open hint now offers to undo them.
    if (hint) openHint(game, hint)
  }

  function undoMistakes(): void {
    if (!state.game) return
    rules.undoMistakes(state.game)
    boardChanged()
    save()
    // The result screen offers this too, and its outcome is now outdated.
    closeResult()
  }

  function openResult(game: rules.Game): void {
    const { newBest, previousBest } = state
    state.result = {
      solved: game.solved,
      mistakes: game.wrong.length,
      time: timer.time(),
      // A new best time is saved by now, so the one before it was noted down.
      best: newBest ? previousBest : loadBestTimes()[game.difficulty],
      newBest: newBest === true,
      counts: game.timed,
      // A game saved before there was undo may have nothing to take back.
      canUndo: game.history.length > 0,
    }
    startOrStopTimer()
  }

  function reopenResult(): void {
    const { game, result } = state
    if (result || !game || game.wrong.length === 0 || game.values.includes(0)) return
    openResult(game)
  }

  function closeResult(): void {
    state.result = undefined
    startOrStopTimer()
  }

  function setActive(value: boolean): void {
    active = value
    startOrStopTimer()
  }

  function startOrStopTimer(): void {
    const wasRunning = state.running
    state.running = active && !state.result && state.game?.solved === false
    timer.setRunning(state.running)
    // The app may be closed next.
    if (wasRunning && !state.running) save()
  }

  function time(): number {
    return timer.time()
  }

  function saveNowAndThen(): void {
    if (state.game && timer.time() - state.game.time >= SAVE_EVERY) save()
  }

  /** Saves the game with the time played up to now. */
  function save(): void {
    if (!state.game) return
    rules.setTime(state.game, Math.floor(timer.time()))
    saveGame(state.game)
  }

  /** Records the time of a solved game, if it can be a best time. */
  function recordBestTime(game: rules.Game): void {
    if (!game.timed) return
    state.previousBest = loadBestTimes()[game.difficulty]
    state.newBest = saveBestTime(game.difficulty, game.time)
  }

  /** Returns the action, followed by the report of the change. */
  function reporting<Args extends unknown[]>(action: (...args: Args) => void) {
    return (...args: Args) => {
      action(...args)
      onChange?.()
    }
  }

  return {
    state,
    markedCells,
    start: reporting(start),
    select: reporting(select),
    enter: reporting(enter),
    erase: reporting(erase),
    clear: reporting(clear),
    toggleNoting: reporting(toggleNoting),
    undo: reporting(undo),
    check: reporting(check),
    showHint: reporting(showHint),
    showStep: reporting(showStep),
    closeHint: reporting(closeHint),
    showMistakes: reporting(showMistakes),
    undoMistakes: reporting(undoMistakes),
    reopenResult: reporting(reopenResult),
    closeResult: reporting(closeResult),
    setActive: reporting(setActive),
    time,
    saveNowAndThen,
    bestTimes: loadBestTimes,
  }
}

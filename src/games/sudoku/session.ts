// The state of play, and one function for each thing the player can do to the board. The view calls
// these and only reads the state, so the rules of playing can be tested without a page. The time
// played and saving are handled here too.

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
}

/** What a number did: nothing can be entered now, or it was taken, maybe with the final check. */
export type Entry = 'ignored' | 'entered' | 'checked'

/** What there is to say when the player asks for a hint. */
export interface Advice {
  /** The next number. Not given while there are mistakes, or if the solver finds none. */
  hint?: Hint
  mistakes: number
  offerShowMistakes: boolean
  offerUndoMistakes: boolean
}

/** The actions that return a boolean tell whether they could be taken. */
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
  enter(digit: number): Entry
  erase(): boolean
  toggleNoting(): boolean
  undo(): boolean
  /** Selects the cell of the next number, if one can be given. */
  showHint(): Advice | undefined
  showMistakes(): boolean
  undoMistakes(): boolean
  /**
   * To be told whether the player has the game in front of them. Returns whether the time runs,
   * which it does only for an unsolved game.
   */
  setActive(active: boolean): boolean
  /** The time played in milliseconds. */
  time(): number
  /** To be called regularly while the time runs. Saves if the last save is a while ago. */
  saveNowAndThen(): void
  bestTimes(): BestTimes
}

/** Continues the saved game, if there is one. */
export function createSession(now?: () => number): Session {
  const state: { -readonly [Field in keyof SessionState]: SessionState[Field] } = {
    game: loadGame(),
    noting: false,
    mistakesShown: false,
  }
  let timer = createTimer(state.game?.time ?? 0, now)
  let active = false
  let running = false

  function markedCells(): readonly number[] {
    const { game, mistakesShown } = state
    if (!game) return []
    return mistakesShown ? rules.mistakesOf(game) : game.wrong
  }

  function start(puzzle: Puzzle): void {
    state.game = rules.createGame(puzzle)
    state.selected = undefined
    state.noting = false
    state.mistakesShown = false
    state.newBest = undefined
    timer = createTimer(0, now)
    startOrStopTimer()
    save()
  }

  function select(cell: number): void {
    if (state.game) state.selected = cell
  }

  function enter(digit: number): Entry {
    const { game, selected } = state
    if (!game || game.solved || selected === undefined) return 'ignored'
    const before = game.values[selected]
    if (state.noting) rules.toggleNote(game, selected, digit)
    else rules.setCell(game, selected, before === digit ? 0 : digit)
    state.mistakesShown = false
    // Solving stops the time, which is saved before the best time is recorded.
    startOrStopTimer()
    save()
    if (game.solved) recordBestTime(game)
    // The final check ran if this filled the board. A tap on a clue, say, changes nothing.
    const checked = game.values[selected] !== before && !game.values.includes(0)
    return checked ? 'checked' : 'entered'
  }

  function erase(): boolean {
    const { game, selected } = state
    if (!game || selected === undefined) return false
    rules.erase(game, selected)
    state.mistakesShown = false
    save()
    return true
  }

  function toggleNoting(): boolean {
    if (!state.game || state.game.solved) return false
    state.noting = !state.noting
    return true
  }

  function undo(): boolean {
    if (!state.game) return false
    rules.undo(state.game)
    state.mistakesShown = false
    save()
    return true
  }

  function showHint(): Advice | undefined {
    const { game } = state
    if (!game) return undefined
    const mistakes = rules.mistakesOf(game).length
    // With a wrong number on the board, the solver would come to wrong conclusions.
    const hint = mistakes === 0 ? hintFor(game.values) : undefined
    const allMarked = markedCells().length === mistakes
    if (hint) {
      rules.markHelped(game)
      state.selected = hint.cell
      save()
    }
    return {
      hint,
      mistakes,
      offerShowMistakes: mistakes > 0 && !allMarked,
      // A game saved before there was undo may have nothing to take back.
      offerUndoMistakes: mistakes > 0 && allMarked && game.history.length > 0,
    }
  }

  function showMistakes(): boolean {
    if (!state.game) return false
    state.mistakesShown = true
    // This is help, like a hint.
    rules.markHelped(state.game)
    save()
    return true
  }

  function undoMistakes(): boolean {
    if (!state.game) return false
    rules.undoMistakes(state.game)
    state.mistakesShown = false
    save()
    return true
  }

  function setActive(value: boolean): boolean {
    const wasRunning = running
    active = value
    startOrStopTimer()
    // The app may be closed next.
    if (wasRunning && !running) save()
    return running
  }

  function startOrStopTimer(): void {
    running = active && state.game?.solved === false
    timer.setRunning(running)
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

  return {
    state,
    markedCells,
    start,
    select,
    enter,
    erase,
    toggleNoting,
    undo,
    showHint,
    showMistakes,
    undoMistakes,
    setActive,
    time,
    saveNowAndThen,
    bestTimes: loadBestTimes,
  }
}

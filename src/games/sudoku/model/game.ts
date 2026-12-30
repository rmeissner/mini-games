// The state of a game. It is plain data that can be stored as JSON.

import { bitOf, CELLS } from './board'
import type { Puzzle } from './generator'

export interface Game extends Puzzle {
  /** The board as the player sees it: the clues and the entered numbers. */
  values: number[]
  /**
   * The noted possible numbers of each cell, as a bitmask (see board.ts). A cell with a number
   * keeps them, hidden, until the number is cleared.
   */
  notes: number[]
  /** The cells that the last check marked as wrong and that were not changed since. */
  wrong: number[]
  solved: boolean
  /** One step for each change that can be undone, the latest last. */
  history: Step[]
  /** The time played in milliseconds, as of the last save. Undo does not change it. */
  time: number
  /** Whether it can be a best time: counted from the start, and no hint was used. */
  timed: boolean
}

/** What one cell held before a change. Every change affects only one cell. */
export type Step = [cell: number, value: number, notes: number, marked: boolean]

export function createGame(puzzle: Puzzle): Game {
  const notes = CELLS.map(() => 0)
  const values = [...puzzle.clues]
  return { ...puzzle, values, notes, wrong: [], solved: false, history: [], time: 0, timed: true }
}

export function isClue(game: Game, cell: number): boolean {
  return game.clues[cell] !== 0
}

/**
 * Enters a number into a cell, or clears it with 0. Clues and solved games stay as they are. A
 * number entered when all cells are filled runs the final check.
 */
export function setCell(game: Game, cell: number, digit: number): void {
  changeCell(game, cell, digit, game.notes[cell] ?? 0)
  if (digit !== 0) check(game)
}

/** Adds the digit to the notes of an empty cell, or removes it if it is noted already. */
export function toggleNote(game: Game, cell: number, digit: number): void {
  if (game.values[cell] !== 0) return
  changeCell(game, cell, 0, (game.notes[cell] ?? 0) ^ bitOf(digit))
}

/** Clears the number of a cell, which shows its notes again, or else clears the notes. */
export function erase(game: Game, cell: number): void {
  changeCell(game, cell, 0, game.values[cell] === 0 ? 0 : (game.notes[cell] ?? 0))
}

/** Takes back the latest change, including the removal of a mark. */
export function undo(game: Game): void {
  const step = game.history.pop()
  if (!step) return
  const [cell, value, notes, marked] = step
  game.values[cell] = value
  game.notes[cell] = notes
  unmark(game, cell)
  if (marked) game.wrong.push(cell)
}

/**
 * Takes back changes, the latest first, until no wrong number is left. A game saved before there
 * was undo cannot go back that far, so the mistakes that remain are marked.
 */
export function undoMistakes(game: Game): void {
  while (game.history.length > 0 && mistakesOf(game).length > 0) undo(game)
  game.wrong = mistakesOf(game)
}

/** The cells that hold a number other than the one of the solution. */
export function mistakesOf(game: Game): number[] {
  return CELLS.filter((cell) => {
    const value = game.values[cell]
    return value !== 0 && value !== game.solution[cell]
  })
}

/** Every change by the player goes through here, so that it can be undone. */
function changeCell(game: Game, cell: number, value: number, notes: number): void {
  const before = game.values[cell] ?? 0
  const noted = game.notes[cell] ?? 0
  if (game.solved || isClue(game, cell) || (value === before && notes === noted)) return
  game.history.push([cell, before, noted, game.wrong.includes(cell)])
  game.values[cell] = value
  game.notes[cell] = notes
  unmark(game, cell)
}

function unmark(game: Game, cell: number): void {
  game.wrong = game.wrong.filter((other) => other !== cell)
}

/** The final check of a full board: marks the wrong cells, or else the game is solved. */
function check(game: Game): void {
  if (game.values.includes(0)) return
  game.wrong = mistakesOf(game)
  game.solved = game.wrong.length === 0
  // A solved game is finished, so there is nothing left to undo.
  if (game.solved) game.history = []
}

// The state of a game and all functions that change it. The state is plain data, so it can be saved
// as JSON and used right after loading. It is read-only for all other files, lists included.

import { ALL_DIGITS, type Board, bitOf, CELLS } from './board'
import type { Puzzle } from './puzzle'

/** How often the player can check a game for mistakes that still counts for the best time. */
export const FREE_CHECKS = 3

export interface Game extends Puzzle {
  /** The board as the player sees it: the clues and the entered numbers. */
  readonly values: Board
  /**
   * The noted possible numbers of each cell, as a bitmask (see board.ts). A cell with a number
   * keeps them, hidden, until the number is cleared.
   */
  readonly notes: readonly number[]
  /** The cells that the last check marked as wrong and that were not changed since. */
  readonly wrong: readonly number[]
  readonly solved: boolean
  /** The changes that can be undone, the latest last. */
  readonly history: readonly Change[]
  /** The time played in milliseconds, as of the last save. Undo does not change it. */
  readonly time: number
  /** Whether it can be a best time: counted from the start, and played without help. */
  readonly timed: boolean
  /** How many free checks are left. */
  readonly checksLeft: number
  /** Whether the numbers were checked and not changed since. Checking again would tell nothing. */
  readonly checked: boolean
}

/**
 * For the functions of this file that change a game. TypeScript lets others pass their read-only
 * Game to them. Lists are replaced instead of changed.
 */
type WritableGame = { -readonly [Field in keyof Game]: Game[Field] }

/** A change that can be undone: what its cell held before. Every change affects only one cell. */
export type Change = readonly [cell: number, value: number, notes: number, marked: boolean]

/** A new game. All numbers are noted in the empty cells, so that the player can cross them off. */
export function createGame(puzzle: Puzzle): Game {
  const notes = puzzle.clues.map((clue) => (clue === 0 ? ALL_DIGITS : 0))
  const values = puzzle.clues
  return {
    ...puzzle,
    values,
    notes,
    wrong: [],
    solved: false,
    history: [],
    time: 0,
    timed: true,
    checksLeft: FREE_CHECKS,
    checked: false,
  }
}

export function isClue(game: Game, cell: number): boolean {
  return game.clues[cell] !== 0
}

/**
 * To be called when the player gets help, e.g. a hint. A time reached with help does not compare to
 * the others, so the game cannot set a best time anymore.
 */
export function markHelped(game: WritableGame): void {
  game.timed = false
}

/** Whether a free check can be used now. */
export function canCheck(game: Game): boolean {
  return game.checksLeft > 0 && !game.checked
}

/** Uses up one of the free checks. What it finds is up to `mistakesOf`. */
export function useCheck(game: WritableGame): void {
  if (!canCheck(game)) return
  game.checksLeft -= 1
  game.checked = true
}

/** Notes down the time played up to now, in milliseconds. */
export function setTime(game: WritableGame, time: number): void {
  game.time = time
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

/** Whether the player has entered any numbers that `clearNumbers` can remove. */
export function hasNumbers(game: Game): boolean {
  return !game.solved && game.values.some((value, cell) => value !== game.clues[cell])
}

/** Whether there are any notes that `clearNotes` can remove. */
export function hasNotes(game: Game): boolean {
  return !game.solved && game.notes.some((notes) => notes !== 0)
}

/** Removes all entered numbers, which shows the notes of their cells again. */
export function clearNumbers(game: Game): void {
  for (const cell of CELLS) changeCell(game, cell, 0, game.notes[cell] ?? 0)
}

/** Removes all notes, also those hidden by a number. */
export function clearNotes(game: Game): void {
  for (const cell of CELLS) changeCell(game, cell, game.values[cell] ?? 0, 0)
}

/** Takes back the latest change, including the removal of a mark. */
export function undo(game: WritableGame): void {
  const change = game.history.at(-1)
  if (!change) return
  game.history = game.history.slice(0, -1)
  const [cell, value, notes, marked] = change
  const sameValue = value === game.values[cell]
  game.values = game.values.with(cell, value)
  game.notes = game.notes.with(cell, notes)
  // A mark belongs to the number, so it stays if only the notes change.
  if (sameValue) return
  game.checked = false
  unmark(game, cell)
  if (marked) game.wrong = [...game.wrong, cell]
}

/**
 * Takes back changes, the latest first, until no wrong number is left. A game saved before there
 * was undo cannot go back that far, so the mistakes that remain are marked.
 */
export function undoMistakes(game: WritableGame): void {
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
function changeCell(game: WritableGame, cell: number, value: number, notes: number): void {
  const before = game.values[cell] ?? 0
  const noted = game.notes[cell] ?? 0
  if (game.solved || isClue(game, cell) || (value === before && notes === noted)) return
  game.history = [...game.history, [cell, before, noted, game.wrong.includes(cell)]]
  game.values = game.values.with(cell, value)
  game.notes = game.notes.with(cell, notes)
  if (value === before) return
  game.checked = false
  unmark(game, cell)
}

function unmark(game: WritableGame, cell: number): void {
  game.wrong = game.wrong.filter((other) => other !== cell)
}

/** The final check of a full board: marks the wrong cells, or else the game is solved. */
function check(game: WritableGame): void {
  if (game.values.includes(0)) return
  game.wrong = mistakesOf(game)
  game.solved = game.wrong.length === 0
  game.checked = true
  // A solved game is finished, so there is nothing left to undo.
  if (game.solved) game.history = []
}

// The state of a game. It is plain data that can be stored as JSON.

import { CELLS } from './board'
import type { Puzzle } from './generator'

export interface Game extends Puzzle {
  /** The board as the player sees it: the clues and the entered numbers. */
  values: number[]
  /** The cells that the last check marked as wrong and that were not changed since. */
  wrong: number[]
  solved: boolean
}

export function createGame(puzzle: Puzzle): Game {
  return { ...puzzle, values: [...puzzle.clues], wrong: [], solved: false }
}

export function isClue(game: Game, cell: number): boolean {
  return game.clues[cell] !== 0
}

/** Enters a number into a cell, or erases it with 0. Clues and solved games stay as they are. */
export function setCell(game: Game, cell: number, digit: number): void {
  if (game.solved || isClue(game, cell) || game.values[cell] === digit) return
  game.values[cell] = digit
  game.wrong = game.wrong.filter((other) => other !== cell)
}

export function isFull(game: Game): boolean {
  return !game.values.includes(0)
}

/** The final check of a full board: marks the wrong cells, or else the game is solved. */
export function check(game: Game): void {
  if (!isFull(game)) return
  game.wrong = CELLS.filter((cell) => game.values[cell] !== game.solution[cell])
  game.solved = game.wrong.length === 0
}

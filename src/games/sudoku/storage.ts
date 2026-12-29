// Keeps the game in progress on the device. Storage can be unavailable, full or hold anything, so
// none of these functions throws: without it, the game is just not there after a restart.

import type { Board } from './board'
import type { Game } from './game'
import { isDifficulty } from './generator'

const KEY = 'sudoku-game'
/** To be increased when the saved data changes in a way that older data no longer fits. */
const VERSION = 1

/** Saves the game, or removes the saved one once the game is solved. */
export function saveGame(game: Game): void {
  try {
    if (game.solved) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...game }))
  } catch {
    // Playing goes on without saving.
  }
}

/** The saved game, or undefined if there is none that can be continued. */
export function loadGame(): Game | undefined {
  try {
    return parseGame(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return undefined
  }
}

/** Checks saved data, which may be broken or from another version of the app. */
function parseGame(data: unknown): Game | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const saved: Partial<Record<keyof Game | 'version', unknown>> = data
  const { version, difficulty, clues, solution, values, wrong } = saved
  if (version !== VERSION || !isDifficulty(difficulty)) return undefined
  if (!isBoard(clues, 0) || !isBoard(solution, 1) || !isBoard(values, 0)) return undefined
  // A clue is the right number of its cell, and the player cannot change it.
  if (
    clues.some((clue, cell) => clue !== 0 && (clue !== solution[cell] || clue !== values[cell]))
  ) {
    return undefined
  }
  // Only a cell with a wrong number can be marked.
  if (!Array.isArray(wrong) || !wrong.every((cell) => isMistake(values, solution, cell))) {
    return undefined
  }
  return { difficulty, clues, solution, values: [...values], wrong, solved: false }
}

/** Whether the value names a cell that holds a number other than the right one. */
function isMistake(values: Board, solution: Board, cell: unknown): boolean {
  if (typeof cell !== 'number') return false
  const value = values[cell]
  return value !== undefined && value !== 0 && value !== solution[cell]
}

/** Whether the value is a list of 81 whole numbers from `lowest` to 9. */
function isBoard(value: unknown, lowest: number): value is number[] & Board {
  return (
    Array.isArray(value) &&
    value.length === 81 &&
    value.every((digit) => Number.isInteger(digit) && digit >= lowest && digit <= 9)
  )
}

// What a puzzle is. Not part of the generator, which only the worker is to use.

import type { Board } from './board'

const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'] as const

export type Difficulty = (typeof DIFFICULTIES)[number]

export interface Puzzle {
  readonly difficulty: Difficulty
  readonly clues: Board
  readonly solution: Board
}

/** Whether a value, e.g. from storage, names a difficulty. */
export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.some((difficulty) => difficulty === value)
}

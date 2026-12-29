import { type Board, CELLS, DIGITS, PEERS } from './board'
import { type Level, solve } from './solver'

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert'

/** The level of techniques a puzzle needs, and the fewest clues it may have. */
const RULES: Record<Difficulty, { level: Level; minClues: number }> = {
  easy: { level: 1, minClues: 40 },
  medium: { level: 1, minClues: 30 },
  hard: { level: 2, minClues: 26 },
  expert: { level: 3, minClues: 22 },
}

export interface Puzzle {
  difficulty: Difficulty
  clues: Board
  solution: Board
}

/** A function like Math.random, returning numbers from 0 up to but excluding 1. */
type Random = () => number

/**
 * Fills a random board, then removes numbers in random order as long as the solver can still
 * complete the puzzle with the techniques of the level. Starts again if the puzzle turns out not to
 * need that level.
 */
export function generate(difficulty: Difficulty, random: Random = Math.random): Puzzle {
  const { level, minClues } = RULES[difficulty]
  for (;;) {
    const solution = randomSolution(random)
    const clues = [...solution]
    let clueCount = clues.length

    for (const cell of shuffle(CELLS, random)) {
      if (clueCount === minClues) break
      const digit = clues[cell] ?? 0
      clues[cell] = 0
      if (solve(clues, { maxLevel: level }).solved) clueCount--
      else clues[cell] = digit
    }

    const result = solve(clues, { maxLevel: level })
    if (result.solved && result.level === level) return { difficulty, clues, solution }
  }
}

/** Whether a value, e.g. from storage, names a difficulty. */
export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && Object.hasOwn(RULES, value)
}

/** A random completely filled board. */
function randomSolution(random: Random): Board {
  const board: number[] = CELLS.map(() => 0)
  fill(board, random)
  return board
}

/**
 * Fills the empty cells of the board by trying out digits and backtracking. Returns false, leaving
 * the board as it was, if that is impossible.
 */
function fill(board: number[], random: Random): boolean {
  // Continuing with the most restricted cell finds dead ends early.
  let next: { cell: number; digits: number[] } | undefined
  for (const cell of CELLS) {
    if (board[cell] !== 0) continue
    const digits = possibleDigits(board, cell)
    if (!next || digits.length < next.digits.length) next = { cell, digits }
  }
  if (!next) return true

  for (const digit of shuffle(next.digits, random)) {
    board[next.cell] = digit
    if (fill(board, random)) return true
  }
  board[next.cell] = 0
  return false
}

/** The digits that no peer of the cell holds. */
function possibleDigits(board: Board, cell: number): number[] {
  return DIGITS.filter((digit) => !PEERS[cell]?.some((peer) => board[peer] === digit))
}

/** A shuffled copy (Fisher-Yates). */
function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j] as T, result[i] as T]
  }
  return result
}

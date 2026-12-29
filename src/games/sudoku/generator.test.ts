import { describe, expect, it } from 'vitest'
import { generate } from './generator'
import { solve } from './solver'
import { countSolutions, isValidSolution } from './test-utils'

/** Reproducible random numbers (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

function clueCount(clues: readonly number[]): number {
  return clues.filter((digit) => digit !== 0).length
}

describe.each([
  { difficulty: 'easy', level: 1, min: 40, max: 40 },
  // Medium and Hard may get stuck above their minimum, but have to stay clearly below the level
  // before them. Level 1 guarantees that single candidates are enough, level 2 that they are not.
  { difficulty: 'medium', level: 1, min: 30, max: 34 },
  { difficulty: 'hard', level: 2, min: 26, max: 32 },
] as const)('generator ($difficulty)', ({ difficulty, level, min, max }) => {
  it.each([1, 2, 3, 4, 5])('creates a solvable puzzle with seed %i', (seed) => {
    const puzzle = generate(difficulty, seeded(seed))

    expect(puzzle.difficulty).toBe(difficulty)
    expect(clueCount(puzzle.clues)).toBeGreaterThanOrEqual(min)
    expect(clueCount(puzzle.clues)).toBeLessThanOrEqual(max)
    expect(isValidSolution(puzzle.solution)).toBe(true)
    expect(puzzle.clues).toEqual(
      puzzle.solution.map((digit, cell) => (puzzle.clues[cell] === 0 ? 0 : digit)),
    )
    expect(countSolutions(puzzle.clues)).toBe(1)
    expect(solve(puzzle.clues)).toEqual({ solved: true, solution: puzzle.solution, level })
    expect(solve(puzzle.clues, { maxLevel: 1 }).solved).toBe(level === 1)
  })
})

describe('generator', () => {
  it('repeats a puzzle for the same random numbers only', () => {
    expect(generate('easy', seeded(7))).toEqual(generate('easy', seeded(7)))
    expect(generate('easy', seeded(7)).solution).not.toEqual(generate('easy', seeded(8)).solution)
  })

  it('uses Math.random by default', () => {
    expect(countSolutions(generate('medium').clues)).toBe(1)
  })
})

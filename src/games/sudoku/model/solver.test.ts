import { describe, expect, it } from 'vitest'
import { countSolutions, isValidSolution, parseBoard } from '../test-utils'
import { solve } from './solver'

const puzzle = parseBoard(`
  53..7.... 6..195... .98....6.
  8...6...3 4..8.3..1 7...2...6
  .6....28. ...419..5 ....8..79
`)
const solution = parseBoard(`
  534678912 672195348 198342567
  859761423 426853791 713924856
  961537284 287419635 345286179
`)
// Has one solution, but needs far more than groups and X-Wing.
const hardPuzzle = parseBoard(`
  8........ ..36..... .7..9.2..
  .5...7... ....457.. ...1...3.
  ..1....68 ..85...1. .9....4..
`)

/** An empty board with the given digits, as [row, column, digit] counted from 0. */
function boardWith(...clues: [number, number, number][]): number[] {
  const board = Array<number>(81).fill(0)
  for (const [row, column, digit] of clues) board[row * 9 + column] = digit
  return board
}

describe('solver', () => {
  it('completes a known puzzle', () => {
    expect(countSolutions(puzzle)).toBe(1)
    expect(isValidSolution(solution)).toBe(true)

    expect(solve(puzzle)).toEqual({ solved: true, solution, level: 1 })
  })

  it('accepts a full board', () => {
    expect(solve(solution)).toEqual({ solved: true, solution, level: 1 })
  })

  // Each of these puzzles cannot be solved without its technique, not even with all the others.
  it.each([
    [
      'lockedCandidates',
      2,
      `........7 4..2.58.. ...9.8.34
       ..8...... .1...45.. ..739....
       6...321.5 ......... ..2416.8.`,
    ],
    [
      'nakedPairs',
      2,
      `5..3.2... ...5..3.. .6..897.5
       ...2....1 74.....6. 6.2....9.
       ..7.4.... 9..1..... 4....3.28`,
    ],
    [
      'hiddenPairs',
      2,
      `.4...7.8. ..2.68.7. ......1..
       .5.4...92 4..7....3 ....156..
       ......... .29.74... .87.5...1`,
    ],
    [
      'nakedTriples',
      3,
      `.....46.. .7..8.... .......53
       ......... ..3..8.76 687..2.9.
       9.14.72.. 76...51.. .4..2.5..`,
    ],
    [
      'nakedQuads',
      3,
      `..62..... ....5.2.. 4...6..18
       .4......3 9....215. .......8.
       .713.9... ..5.8..3. .6.....7.`,
    ],
    [
      'xWing',
      3,
      `......... 765..1.2. ....4.73.
       9...5.... ..1...8.. 6....72..
       ...9...4. .7.8.46.. ..8.2..5.`,
    ],
  ] as const)('needs %s for a puzzle', (technique, level, text) => {
    const clues = parseBoard(text)
    expect(countSolutions(clues)).toBe(1)
    const stuck = { solved: false, reason: 'stuck' }

    // Stuck with the easier levels only, and also with everything but this technique.
    expect(solve(clues, { maxLevel: level === 2 ? 1 : 2 })).toEqual(stuck)
    // For level 2 the harder techniques are left out, as they could stand in for it.
    expect(solve(clues, { maxLevel: level, without: technique })).toEqual(stuck)
    const result = solve(clues)
    expect(result).toMatchObject({ solved: true, level })
    // The solution keeps the clues and follows the rules, so it is the only one there is.
    const solved = result.solved ? result.solution : []
    expect(isValidSolution(solved)).toBe(true)
    expect(clues).toEqual(solved.map((digit, cell) => (clues[cell] === 0 ? 0 : digit)))
  })

  it('gives up on a puzzle that needs more than all techniques', () => {
    expect(countSolutions(hardPuzzle)).toBe(1)

    expect(solve(hardPuzzle)).toEqual({ solved: false, reason: 'stuck' })
  })

  it('gives up on a puzzle with several solutions', () => {
    // Rows 4 and 5 hold 1 and 3 crosswise in columns 6 and 9, so the two can be swapped.
    const ambiguous = [...solution]
    for (const cell of [32, 35, 41, 44]) ambiguous[cell] = 0
    expect(countSolutions(ambiguous)).toBe(2)

    expect(solve(ambiguous)).toEqual({ solved: false, reason: 'stuck' })
    expect(solve(boardWith())).toEqual({ solved: false, reason: 'stuck' })
  })

  it.each([
    ['a digit twice in a row', boardWith([0, 0, 5], [0, 8, 5])],
    ['a digit twice in a column', boardWith([0, 0, 5], [8, 0, 5])],
    ['a digit twice in a box', boardWith([0, 0, 5], [1, 1, 5])],
    ['a clue that is not a digit', boardWith([0, 0, 10])],
    [
      'a cell without candidates',
      boardWith(
        ...[1, 2, 3, 4, 5, 6, 7, 8].map((d): [number, number, number] => [0, d - 1, d]),
        [1, 8, 9],
      ),
    ],
    [
      'a digit without a place in a row',
      boardWith([1, 0, 1], [2, 3, 1], [3, 6, 1], [4, 7, 1], [5, 8, 1]),
    ],
  ])('reports %s as a contradiction', (_, clues) => {
    expect(solve(clues)).toEqual({ solved: false, reason: 'contradiction' })
  })

  it('does not modify its input', () => {
    const input = Object.freeze([...puzzle])

    solve(input)

    expect(input).toEqual(puzzle)
  })
})

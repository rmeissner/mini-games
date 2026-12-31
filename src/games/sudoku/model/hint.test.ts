import { describe, expect, it } from 'vitest'
import { PUZZLE, parseBoard, TRIPLE_PUZZLE } from '../test-utils'
import { bitOf, CELLS, digitsOf } from './board'
import { type Hint, hintFor } from './hint'

/** The steps in words. */
function textsOf(hint: Hint | undefined): string[] | undefined {
  return hint?.steps.map(({ text }) => text)
}

describe('hint', () => {
  it('gives the only place for a number', () => {
    // The three 1s leave only columns 1 and 3 for the 1 of row 1.
    const board = parseBoard(`
      ......... ...1..... ......1..
      ......... .1....... .........
      ......... ......... .........
    `)

    expect(hintFor(board)).toBeUndefined()
    board[2] = 5
    const hint = hintFor(board)
    expect(hint).toMatchObject({ cell: 0, digit: 1 })
    expect(textsOf(hint)).toEqual(['Hidden single: only place for 1 in row 1'])
    expect(hint?.steps[0]).toMatchObject({
      pattern: [0],
      area: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    })
    expect(cellsIn(hint?.steps[0]?.crossedOff)).toEqual([])
  })

  it('explains all deductions that lead to a number, and no others', () => {
    // An Expert game that was hard to continue.
    const board = parseBoard(`
      ....2..38 ..84.5.2. .2...9.4.
      943....57 5.79...84 28.....93
      ....1.8.2 8.2...3.. 7.....4..
    `)

    const hint = hintFor(board)
    expect(hint).toMatchObject({ cell: 0, digit: 4 })
    expect(textsOf(hint)).toEqual([
      'Naked quad: 3, 6, 7 and 8 in column 5',
      'Locked candidates: 7 of column 5 is in the top middle box',
      'Naked pair: 1 and 6 in row 1',
      'Naked single: only 4 fits here',
    ])
  })

  it('tells which cells a step is about, and what it crosses off', () => {
    const [triple, single] = hintFor(TRIPLE_PUZZLE.clues)?.steps ?? []

    expect(triple).toMatchObject({
      pattern: [36, 45, 46],
      area: [27, 28, 29, 36, 37, 38, 45, 46, 47],
    })
    expect(digitsOf(triple?.digits ?? 0)).toEqual([1, 2, 8])
    expect(digitsOf(triple?.crossedOff[27] ?? 0)).toEqual([1, 2])
    // The solver rules out the 8 here before, but the hint does not show that deduction.
    expect(digitsOf(triple?.crossedOff[38] ?? 0)).toEqual([1, 8])
    expect(cellsIn(triple?.crossedOff)).toEqual([27, 28, 29, 37, 38])
    expect(digitsOf(triple?.possible[27] ?? 0)).toEqual([1, 2, 7])

    // The next step goes on with what is left.
    expect(single?.pattern).toEqual([27])
    expect(digitsOf(single?.possible[27] ?? 0)).toEqual([7])
    expect(cellsIn(single?.crossedOff)).toEqual([])
  })

  it('never crosses off a number of the solution', () => {
    const values = [...TRIPLE_PUZZLE.clues]
    while (values.includes(0)) {
      const hint = hintFor(values)
      if (!hint) throw new Error('No hint found')
      for (const { crossedOff } of hint.steps) {
        const wrong = crossedOff.filter(
          (digits, cell) => digits & bitOf(TRIPLE_PUZZLE.solution[cell] ?? 0),
        )
        expect(wrong).toEqual([])
      }
      values[hint.cell] = hint.digit
    }
  })

  it('leads from the clues to the solution', () => {
    const values = [...PUZZLE.clues]
    while (values.includes(0)) {
      const hint = hintFor(values)
      if (!hint) throw new Error('No hint found')
      expect(values[hint.cell]).toBe(0)
      values[hint.cell] = hint.digit
    }
    expect(values).toEqual(PUZZLE.solution)
  })

  it('finds nothing on a full board or when nothing is certain', () => {
    expect(hintFor(PUZZLE.solution)).toBeUndefined()
    expect(hintFor(parseBoard('.'.repeat(81)))).toBeUndefined()
  })
})

/** The cells that have at least one digit in the given sets. */
function cellsIn(sets: readonly number[] = []): number[] {
  return CELLS.filter((cell) => sets[cell])
}

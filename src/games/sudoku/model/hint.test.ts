import { describe, expect, it } from 'vitest'
import { PUZZLE, parseBoard } from '../test-utils'
import { hintFor } from './hint'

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
    expect(hintFor(board)).toEqual({
      cell: 0,
      digit: 1,
      deductions: ['Hidden single: only place for 1 in row 1'],
    })
  })

  it('explains all deductions that lead to a number, and no others', () => {
    // An Expert game that was hard to continue.
    const board = parseBoard(`
      ....2..38 ..84.5.2. .2...9.4.
      943....57 5.79...84 28.....93
      ....1.8.2 8.2...3.. 7.....4..
    `)

    expect(hintFor(board)).toEqual({
      cell: 0,
      digit: 4,
      deductions: [
        'Naked quad: 3, 6, 7 and 8 in column 5',
        'Locked candidates: 7 of column 5 is in the top middle box',
        'Naked pair: 1 and 6 in row 1',
        'Naked single: only 4 fits here',
      ],
    })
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

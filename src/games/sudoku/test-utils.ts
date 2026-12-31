// Independent checks for the tests. They share no code with the solver and generator.
//
// Solutions are counted by brute force on purpose. The solver of the game (model/solver.ts) works
// like a player and crosses off candidates, but when it gets stuck it cannot tell whether a puzzle
// is too hard or has several solutions. Trying out everything can, and it would also reveal a
// mistake in the solver's logic.

import type { Board } from './model/board'
import type { Puzzle } from './model/puzzle'

/**
 * Reads a board written as 81 characters, with '.' for empty cells, so that tests can show puzzles
 * in a readable form. Whitespace is ignored and can be used to group the cells.
 */
export function parseBoard(text: string): number[] {
  return [...text.replace(/\s/g, '')].map((character) =>
    character === '.' ? 0 : Number(character),
  )
}

/**
 * Whether the digit can go into the cell without breaking the Sudoku rule: no other cell in the
 * same row, column or box holds it. The cell's own content does not matter.
 */
function fits(board: Board, cell: number, digit: number): boolean {
  // A cell's index counts row by row, nine cells per row.
  const row = Math.floor(cell / 9)
  const column = cell % 9
  return board.every((other, index) => {
    const otherRow = Math.floor(index / 9)
    const otherColumn = index % 9
    // Three rows form a band and three columns a stack. A box is where one of each cross.
    const sameBox =
      Math.floor(otherRow / 3) === Math.floor(row / 3) &&
      Math.floor(otherColumn / 3) === Math.floor(column / 3)
    const related = otherRow === row || otherColumn === column || sameBox
    return index === cell || !related || other !== digit
  })
}

/**
 * Whether every cell is filled and no row, column or box repeats a digit. Tests use it to check
 * finished boards without relying on the code under test.
 */
export function isValidSolution(board: Board): boolean {
  return (
    board.length === 81 &&
    board.every((digit, cell) => digit >= 1 && digit <= 9 && fits(board, cell, digit))
  )
}

/**
 * Counts the solutions of valid clues, stopping at `limit`. Tests use it to prove that a puzzle
 * has exactly one solution. The default limit of 2 is enough for that: it tells apart none, one
 * and several.
 */
export function countSolutions(clues: Board, limit = 2): number {
  // The search writes into the board, so it gets a copy.
  return search([...clues], limit)
}

/**
 * Counts by backtracking: put a digit into an empty cell, count the solutions of that board the
 * same way, then try the next digit. A cell that no digit fits ends that attempt.
 */
function search(board: number[], limit: number): number {
  // Take the empty cell with the fewest fitting digits. This means fewer attempts, and a cell
  // that nothing fits is noticed at once.
  let next: { cell: number; digits: number[] } | undefined
  for (let cell = 0; cell < 81; cell++) {
    if (board[cell] !== 0) continue
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => fits(board, cell, digit))
    if (!next || digits.length < next.digits.length) next = { cell, digits }
  }
  // No empty cell is left, so the board is one solution.
  if (!next) return 1

  let count = 0
  for (const digit of next.digits) {
    // Enough found. An almost empty board has far too many solutions to count them all.
    if (count >= limit) break
    board[next.cell] = digit
    count += search(board, limit - count)
  }
  // Empty the cell again. The caller goes on with other digits and expects the board unchanged.
  board[next.cell] = 0
  return count
}

/** A fixed puzzle for tests of the game. The first two empty cells are row 1, columns 3 and 4. */
export const PUZZLE: Puzzle = {
  difficulty: 'easy',
  clues: parseBoard(`
    53..7.... 6..195... .98....6.
    8...6...3 4..8.3..1 7...2...6
    .6....28. ...419..5 ....8..79
  `),
  solution: parseBoard(`
    534678912 672195348 198342567
    859761423 426853791 713924856
    961537284 287419635 345286179
  `),
}

/**
 * An Expert puzzle, given here in the middle of the game. It goes on with a naked triple: 1, 2 and 8
 * take cells 36, 45 and 46 of the middle left box, which leaves only 7 for cell 27.
 */
export const TRIPLE_PUZZLE: Puzzle = {
  difficulty: 'expert',
  clues: parseBoard(`
    9...71..8 ....2...7 487..6.12
    .......89 ...6.7.25 ..5.49376
    3....47.1 6.....294 .4....8.3
  `),
  solution: parseBoard(`
    923571648 561428937 487396512
    736215489 894637125 215849376
    352984761 678153294 149762853
  `),
}

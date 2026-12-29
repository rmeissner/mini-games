/** The 81 cells of a 9x9 Sudoku, row by row. A cell holds 1-9, or 0 when it is empty. */
export type Board = readonly number[]

export const DIGITS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9]
export const CELLS: readonly number[] = Array.from({ length: 81 }, (_, cell) => cell)

// A set of digits is stored as a bitmask: one number with a bit for each digit, from the right.
// 0b000000101 is the set of 1 and 3, and 0 is the empty set. This is much faster than a Set, which
// matters because the generator runs the solver very often, and can be saved as JSON.
// With two masks a and b:
//   a | b   digits in a or b
//   a & b   digits in both
//   a & ~b  digits in a, but not in b
//   a ^ b   digits in only one of them, so a ^ bitOf(3) adds 3 to a or removes it
export const ALL_DIGITS = 0b111111111

/** The set that holds only this digit, e.g. 0b100 for 3. */
export function bitOf(digit: number): number {
  return 1 << (digit - 1)
}

/** The digits of a set in ascending order, e.g. [1, 3] for 0b101. */
export function digitsOf(mask: number): number[] {
  return DIGITS.filter((digit) => mask & bitOf(digit))
}

function rowOf(cell: number): number {
  return Math.floor(cell / 9)
}

function columnOf(cell: number): number {
  return cell % 9
}

function boxOf(cell: number): number {
  return Math.floor(rowOf(cell) / 3) * 3 + Math.floor(columnOf(cell) / 3)
}

function groupBy(groupOf: (cell: number) => number): number[][] {
  return DIGITS.map((_, group) => CELLS.filter((cell) => groupOf(cell) === group))
}

export const ROWS = groupBy(rowOf)
export const COLUMNS = groupBy(columnOf)
export const BOXES = groupBy(boxOf)

/** All groups of nine cells that must contain every digit exactly once. */
export const UNITS = [...ROWS, ...COLUMNS, ...BOXES]

/** For every cell, the other cells that must not hold the same digit. */
export const PEERS = CELLS.map((cell) => {
  const sharing = UNITS.filter((unit) => unit.includes(cell)).flat()
  return [...new Set(sharing)].filter((peer) => peer !== cell)
})

/**
 * The cells whose number is on the board a second time in their row, column or box. With a 5 in the
 * first and the last cell of a row, both are in conflict. Empty cells never are.
 */
export function conflictsOf(board: Board): number[] {
  return CELLS.filter(
    (cell) => board[cell] !== 0 && PEERS[cell]?.some((peer) => board[peer] === board[cell]),
  )
}

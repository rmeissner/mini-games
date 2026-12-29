/** The 81 cells of a 9x9 Sudoku, row by row. A cell holds 1-9, or 0 when it is empty. */
export type Board = readonly number[]

export const DIGITS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9]
export const CELLS: readonly number[] = Array.from({ length: 81 }, (_, cell) => cell)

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

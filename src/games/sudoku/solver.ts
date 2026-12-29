// Solves like a player: a digit is only placed when logic forces it, and nothing is ever tried out.
// A solved board is therefore the only solution of its clues.

import { type Board, CELLS, DIGITS, PEERS, UNITS } from './board'

export type SolveResult =
  | { solved: true; solution: Board }
  // 'stuck': needs more than the known techniques, or has several solutions.
  // 'contradiction': the clues have no solution.
  | { solved: false; reason: 'stuck' | 'contradiction' }

// A set of digits is stored as a bitmask: one number with a bit for each digit, from the right.
// 0b000000101 is the set of 1 and 3. This is much faster than a Set, which matters because the
// generator runs the solver very often. With two masks a and b:
//   a | b   digits in a or b
//   a & b   digits in both
//   a & ~b  digits in a, but not in b
const ALL_DIGITS = 0b111111111

/** The set that holds only this digit, e.g. 0b100 for 3. */
function bitOf(digit: number): number {
  return 1 << (digit - 1)
}

/** The digit of a set with one digit, e.g. 3 for 0b100. */
function digitOf(bit: number): number {
  return 32 - Math.clz32(bit)
}

/** The set with only the smallest digit of the mask, e.g. 0b100 for 0b10100. */
function lowestBit(mask: number): number {
  return mask & -mask
}

function hasOneBit(mask: number): boolean {
  return mask !== 0 && mask === lowestBit(mask)
}

interface Grid {
  values: number[]
  /** For each empty cell, the mask of the digits still possible. Filled cells have none. */
  candidates: number[]
}

function candidatesOf(grid: Grid, cell: number): number {
  return grid.candidates[cell] ?? 0
}

export function solve(clues: Board): SolveResult {
  const grid: Grid = {
    values: CELLS.map(() => 0),
    candidates: CELLS.map(() => ALL_DIGITS),
  }

  for (const cell of CELLS) {
    const digit = clues[cell] ?? 0
    if (digit === 0) continue
    // Also rejects clues that repeat a digit within a row, column or box.
    if (!DIGITS.includes(digit) || !(candidatesOf(grid, cell) & bitOf(digit))) {
      return { solved: false, reason: 'contradiction' }
    }
    place(grid, cell, bitOf(digit))
  }

  // Every round fills at least one cell or returns, so this ends.
  while (grid.values.includes(0)) {
    if (hasContradiction(grid)) return { solved: false, reason: 'contradiction' }
    const progress = placeNakedSingles(grid) || placeHiddenSingles(grid)
    if (!progress) return { solved: false, reason: 'stuck' }
  }
  return { solved: true, solution: grid.values }
}

/** Writes the digit into the cell and crosses it off in the cell's row, column and box. */
function place(grid: Grid, cell: number, bit: number): void {
  grid.values[cell] = digitOf(bit)
  grid.candidates[cell] = 0
  for (const peer of PEERS[cell] ?? []) grid.candidates[peer] = candidatesOf(grid, peer) & ~bit
}

/** An empty cell without candidates, or a unit with no place left for one of its digits. */
function hasContradiction(grid: Grid): boolean {
  if (CELLS.some((cell) => grid.values[cell] === 0 && candidatesOf(grid, cell) === 0)) return true

  return UNITS.some((unit) => {
    // The digits that are already in the unit or can still go into one of its cells.
    let placedOrPossible = 0
    for (const cell of unit) {
      const value = grid.values[cell] ?? 0
      placedOrPossible |= value === 0 ? candidatesOf(grid, cell) : bitOf(value)
    }
    return placedOrPossible !== ALL_DIGITS
  })
}

/** Fills the cells that have only one candidate. Returns whether there were any. */
function placeNakedSingles(grid: Grid): boolean {
  let progress = false
  for (const cell of CELLS) {
    const mask = candidatesOf(grid, cell)
    if (!hasOneBit(mask)) continue
    place(grid, cell, mask)
    progress = true
  }
  return progress
}

/**
 * Places the digits that have only one possible cell in a row, column or box. Returns whether
 * there were any.
 *
 * Such a cell can have other candidates too. If 7 is possible in only one cell of a row, it has to
 * go there, even if that cell could also hold 2 or 5.
 */
function placeHiddenSingles(grid: Grid): boolean {
  let progress = false
  for (const unit of UNITS) {
    // Go through the cells and note which digits were seen as a candidate, and which of them were
    // seen again in a later cell. For cells with the candidates {2,5}, {2,5,7} and {2}:
    //   seen = {2,5,7}, seenAgain = {2,5}, so 7 has only one possible cell.
    let seen = 0
    let seenAgain = 0
    for (const cell of unit) {
      const candidates = candidatesOf(grid, cell)
      seenAgain |= seen & candidates
      seen |= candidates
    }

    // Take the digits seen exactly once, one after the other.
    let singles = seen & ~seenAgain
    while (singles !== 0) {
      const bit = lowestBit(singles)
      singles &= ~bit
      // There may be no cell anymore, if the only one was just filled with another digit.
      const cell = unit.find((cell) => candidatesOf(grid, cell) & bit)
      if (cell === undefined) continue
      place(grid, cell, bit)
      progress = true
    }
  }
  return progress
}

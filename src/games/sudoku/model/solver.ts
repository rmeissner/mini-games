// Solves like a player: a digit is only placed when logic forces it, and nothing is ever tried out.
// A solved board is therefore the only solution of its clues.

import { ALL_DIGITS, type Board, bitOf, CELLS, COLUMNS, DIGITS, PEERS, ROWS, UNITS } from './board'

/** How hard a technique is. 1: single candidates. 2: locked candidates and pairs. 3: groups and X-Wing. */
export type Level = 1 | 2 | 3

/** All techniques, easiest first. Each returns whether it placed a digit or removed a candidate. */
const TECHNIQUES = [
  { name: 'nakedSingles', level: 1, apply: placeNakedSingles },
  { name: 'hiddenSingles', level: 1, apply: placeHiddenSingles },
  { name: 'lockedCandidates', level: 2, apply: removeLockedCandidates },
  { name: 'nakedPairs', level: 2, apply: removeNakedGroups, size: 2 },
  { name: 'hiddenPairs', level: 2, apply: removeHiddenPairs },
  { name: 'nakedTriples', level: 3, apply: removeNakedGroups, size: 3 },
  { name: 'nakedQuads', level: 3, apply: removeNakedGroups, size: 4 },
  { name: 'xWing', level: 3, apply: removeXWings },
] as const

/** Restricts the techniques the solver may use. By default it uses all of them. */
export interface Limits {
  maxLevel?: Level
  without?: (typeof TECHNIQUES)[number]['name']
}

export type SolveResult =
  // level: that of the hardest technique the solver had to use.
  | { solved: true; solution: Board; level: Level }
  // 'stuck': needs more than the allowed techniques, or has several solutions.
  // 'contradiction': the clues have no solution.
  | { solved: false; reason: 'stuck' | 'contradiction' }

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

/** How many digits the set holds. */
function countDigits(mask: number): number {
  let count = 0
  for (let rest = mask; rest !== 0; rest &= ~lowestBit(rest)) count++
  return count
}

/** All sets of up to four digits, by their size: DIGIT_SETS[2] are the pairs. */
const DIGIT_SETS = [0, 1, 2, 3, 4].map((size) =>
  Array.from({ length: ALL_DIGITS + 1 }, (_, set) => set).filter(
    (set) => countDigits(set) === size,
  ),
)

/** One use of a technique, for explaining how a digit was found. */
export interface Deduction {
  technique:
    | 'nakedSingle'
    | 'hiddenSingle'
    | 'lockedCandidates'
    | 'nakedGroup'
    | 'hiddenPair'
    | 'xWing'
  /** The set of digits that the technique is about. */
  digits: number
  /** The cells that these digits go into. */
  cells: readonly number[]
  /** The rows, columns or boxes in which the technique was used. */
  units: number[][]
  /** For locked candidates, the second unit that all the cells belong to. */
  sharedUnit?: number[]
  /** The candidates that were crossed off. None if the technique placed a digit. */
  removed: { cell: number; digits: number }[]
  /**
   * What the technique rules out: none of the digits can go into any of the cells. This can be more
   * than was crossed off, as an earlier deduction may have done a part of it.
   */
  excluded?: { cells: readonly number[]; digits: number }
}

type Reason = Omit<Deduction, 'removed' | 'excluded'>

interface Grid {
  values: number[]
  /** For each empty cell, the mask of the digits still possible. Filled cells have none. */
  candidates: number[]
  /** Collects the deductions, if they are of interest. */
  deductions?: Deduction[]
}

function candidatesOf(grid: Grid, cell: number): number {
  return grid.candidates[cell] ?? 0
}

export function solve(clues: Board, { maxLevel = 3, without }: Limits = {}): SolveResult {
  const allowed = TECHNIQUES.filter(({ name, level }) => level <= maxLevel && name !== without)
  const grid = createGrid(clues)
  if (!grid) return { solved: false, reason: 'contradiction' }

  let level: Level = 1
  // Every round fills a cell, removes a candidate or returns, so this ends.
  while (grid.values.includes(0)) {
    if (hasContradiction(grid)) return { solved: false, reason: 'contradiction' }
    const used = applyEasiest(grid, allowed)
    if (!used) return { solved: false, reason: 'stuck' }
    if (used.level > level) level = used.level
  }
  return { solved: true, solution: grid.values, level }
}

/**
 * Solves until the first digit is found, and returns all deductions up to there. The last one gives
 * the digit. Returns no deductions if there is no digit to be found.
 */
export function deductionsToNextDigit(board: Board): Deduction[] {
  const grid = createGrid(board)
  if (!grid) return []
  const deductions: Deduction[] = []
  grid.deductions = deductions
  while (applyEasiest(grid, TECHNIQUES)) {
    // The singles are the only techniques that place a digit instead of removing candidates.
    const found = deductions.findIndex(({ removed }) => removed.length === 0)
    if (found !== -1) return deductions.slice(0, found + 1)
  }
  return []
}

/** The grid with the clues filled in, or undefined if they are invalid or contradict each other. */
function createGrid(clues: Board): Grid | undefined {
  const grid: Grid = {
    values: CELLS.map(() => 0),
    candidates: CELLS.map(() => ALL_DIGITS),
  }
  for (const cell of CELLS) {
    const digit = clues[cell] ?? 0
    if (digit === 0) continue
    // Also rejects clues that repeat a digit within a row, column or box.
    if (!DIGITS.includes(digit) || !(candidatesOf(grid, cell) & bitOf(digit))) return undefined
    place(grid, cell, bitOf(digit))
  }
  return grid
}

type Technique = (typeof TECHNIQUES)[number]

/**
 * Applies the first technique that makes progress and returns it, or undefined if there is none. A
 * harder technique is only tried when all easier ones are of no use.
 */
function applyEasiest(grid: Grid, techniques: readonly Technique[]): Technique | undefined {
  return techniques.find((technique) =>
    'size' in technique ? technique.apply(grid, technique.size) : technique.apply(grid),
  )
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
    grid.deductions?.push({
      technique: 'nakedSingle',
      digits: mask,
      cells: [cell],
      units: [],
      removed: [],
    })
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
      grid.deductions?.push({
        technique: 'hiddenSingle',
        digits: bit,
        cells: [cell],
        units: [unit],
        removed: [],
      })
      progress = true
    }
  }
  return progress
}

/**
 * Crosses the digits of the mask off in the cells, and notes down the reason if deductions are
 * of interest. Returns whether any of the digits was a candidate.
 */
function removeCandidates(
  grid: Grid,
  cells: readonly number[],
  mask: number,
  reason: Reason,
): boolean {
  const removed: Deduction['removed'] = []
  for (const cell of cells) {
    const digits = candidatesOf(grid, cell) & mask
    if (digits === 0) continue
    grid.candidates[cell] = candidatesOf(grid, cell) & ~mask
    removed.push({ cell, digits })
  }
  if (removed.length === 0) return false
  grid.deductions?.push({ ...reason, removed, excluded: { cells, digits: mask } })
  return true
}

/**
 * Locked candidates: if all places for a digit in one unit also belong to a second unit, the digit
 * has to go into one of them, so the rest of the second unit cannot hold it. Returns whether any
 * candidate was removed.
 *
 * For example, if 4 is only possible in the top row of the top left box, it is removed from the
 * other six cells of that row. It works the other way round too: if 4 is only possible in that box
 * within the top row, it is removed from the other two rows of the box.
 */
function removeLockedCandidates(grid: Grid): boolean {
  let progress = false
  for (const unit of UNITS) {
    for (const digit of DIGITS) {
      const bit = bitOf(digit)
      const places = unit.filter((cell) => candidatesOf(grid, cell) & bit)
      // One place is a hidden single, and two units never share more than three cells.
      if (places.length < 2 || places.length > 3) continue
      for (const other of UNITS) {
        if (other === unit || !places.every((cell) => other.includes(cell))) continue
        const rest = other.filter((cell) => !places.includes(cell))
        const reason: Reason = {
          technique: 'lockedCandidates',
          digits: bit,
          cells: places,
          units: [unit],
          sharedUnit: other,
        }
        if (removeCandidates(grid, rest, bit, reason)) progress = true
      }
    }
  }
  return progress
}

/**
 * Naked groups (pairs, triples and quads): if some cells of a unit have only as many different
 * digits between them as there are cells, they take these digits, so no other cell of the unit can
 * hold any of them. Returns whether any candidate was removed.
 *
 * For example, with the candidates {2,8}, {2,8} and {2,5,8}, the third cell has to be 5. The cells
 * do not need the same candidates: {1,2}, {2,3} and {1,3} are a triple that takes 1, 2 and 3.
 */
function removeNakedGroups(grid: Grid, size: number): boolean {
  let progress = false
  for (const unit of UNITS) {
    // Only empty cells with no more candidates than the group has digits can be part of it.
    const fitting = unit.filter((cell) => {
      const count = countDigits(candidatesOf(grid, cell))
      return count > 0 && count <= size
    })
    if (fitting.length < size) continue
    for (const digits of DIGIT_SETS[size] ?? []) {
      // The cells that can hold nothing but these digits.
      const cells = fitting.filter((cell) => (candidatesOf(grid, cell) & ~digits) === 0)
      if (cells.length !== size) continue
      const rest = unit.filter((cell) => !cells.includes(cell))
      const reason: Reason = { technique: 'nakedGroup', digits, cells, units: [unit] }
      if (removeCandidates(grid, rest, digits, reason)) progress = true
    }
  }
  return progress
}

/**
 * Hidden pairs: if two digits are only possible in the same two cells of a unit, they fill these
 * cells, so the cells cannot hold anything else. Returns whether any candidate was removed.
 *
 * For example, if 3 and 7 are only possible in the cells {1,3,7} and {3,7,9} of a row, these two
 * cells become {3,7} and {3,7}.
 */
function removeHiddenPairs(grid: Grid): boolean {
  let progress = false
  for (const unit of UNITS) {
    // Only digits with two places can be part of a pair, which saves trying all the others.
    const twice = DIGITS.filter(
      (digit) => unit.filter((cell) => candidatesOf(grid, cell) & bitOf(digit)).length === 2,
    )
    for (const [index, low] of twice.entries()) {
      // Every digit after the low one, so that each pair is looked at once.
      for (const high of twice.slice(index + 1)) {
        const pair = bitOf(low) | bitOf(high)
        const cells = unit.filter((cell) => candidatesOf(grid, cell) & pair)
        // Both cells need both digits. Otherwise one digit may already be placed in the unit,
        // and the other one could go into either cell.
        const both = cells.every((cell) => (candidatesOf(grid, cell) & pair) === pair)
        if (cells.length !== 2 || !both) continue
        const reason: Reason = { technique: 'hiddenPair', digits: pair, cells, units: [unit] }
        if (removeCandidates(grid, cells, ALL_DIGITS & ~pair, reason)) progress = true
      }
    }
  }
  return progress
}

/**
 * X-Wing: if a digit has only two places in each of two rows, and these are in the same two
 * columns, the two rows put the digit into both of these columns, one each. So no other cell of the
 * two columns can hold it. The same works with rows and columns swapped. Returns whether any
 * candidate was removed.
 *
 * For example, if 6 is only possible in columns 2 and 8, both in row 1 and in row 5, it is removed
 * from the other seven rows of these two columns.
 */
function removeXWings(grid: Grid): boolean {
  let progress = false
  for (const [lines, crossingLines] of [
    [ROWS, COLUMNS],
    [COLUMNS, ROWS],
  ] as const) {
    for (const digit of DIGITS) {
      const bit = bitOf(digit)
      const twoPlaces = lines
        .map((line) => ({ line, places: line.filter((cell) => candidatesOf(grid, cell) & bit) }))
        .filter(({ places }) => places.length === 2)
      for (const [index, first] of twoPlaces.entries()) {
        for (const second of twoPlaces.slice(index + 1)) {
          const corners = [...first.places, ...second.places]
          const crossed = crossingLines.filter((line) =>
            corners.some((cell) => line.includes(cell)),
          )
          // More than two crossing lines: the places of the two lines do not line up.
          if (crossed.length !== 2) continue
          const rest = crossed.flat().filter((cell) => !corners.includes(cell))
          const reason: Reason = {
            technique: 'xWing',
            digits: bit,
            cells: corners,
            units: [first.line, second.line],
          }
          if (removeCandidates(grid, rest, bit, reason)) progress = true
        }
      }
    }
  }
  return progress
}

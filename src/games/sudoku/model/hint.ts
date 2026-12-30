// Explains the next digit that the solver finds, with only the deductions that lead to it.

import { ALL_DIGITS, type Board, CELLS, COLUMNS, digitsOf, ROWS, UNITS } from './board'
import { type Deduction, deductionsToNextDigit } from './solver'

export interface Hint {
  cell: number
  digit: number
  /** The deductions in words, in the order they are made. The last one gives the digit. */
  deductions: string[]
}

/** The next digit for a board without mistakes, or undefined if the solver finds none. */
export function hintFor(board: Board): Hint | undefined {
  const deductions = deductionsToNextDigit(board)
  const last = deductions.at(-1)
  const cell = last?.cells[0]
  if (!last || cell === undefined) return undefined
  const [digit = 0] = digitsOf(last.digits)
  return { cell, digit, deductions: neededDeductions(deductions).map(describe) }
}

/**
 * Leaves out the deductions that the last one does not build on. The solver crosses off whatever it
 * can, all over the board, and most of that has nothing to do with the digit it finds in the end.
 *
 * This goes backwards from the last deduction and collects what has to be crossed off for it. A
 * deduction that crossed off any of that is needed, and so is all that it builds on itself.
 */
function neededDeductions(deductions: Deduction[]): Deduction[] {
  /** For each cell, the digits that have to be crossed off. */
  const required = CELLS.map(() => 0)
  const needed: Deduction[] = []
  for (const deduction of deductions.toReversed()) {
    const isLast = needed.length === 0
    if (!isLast && !deduction.removed.some(({ cell, digits }) => (required[cell] ?? 0) & digits))
      continue
    needed.unshift(deduction)
    const { cells, digits } = conditionOf(deduction)
    for (const cell of cells) required[cell] = (required[cell] ?? 0) | digits
  }
  return needed
}

/** What a deduction builds on: none of the digits is possible in any of the cells. */
function conditionOf(deduction: Deduction): Pick<Deduction, 'cells' | 'digits'> {
  const { technique, digits, cells, units } = deduction
  // The cells can hold nothing but the digits, so all others are crossed off in them.
  if (technique === 'nakedSingle' || technique === 'nakedGroup') {
    return { cells, digits: ALL_DIGITS & ~digits }
  }
  // The digits fit nowhere else in the units, so they are crossed off in the other cells.
  return { cells: units.flat().filter((cell) => !cells.includes(cell)), digits }
}

/** The deduction in words, e.g. "Naked pair: 1 and 6 in row 1". */
function describe({ technique, digits, cells, units, sharedUnit }: Deduction): string {
  const numbers = listOf(digitsOf(digits))
  const place = listOf(units.map(nameOf))
  switch (technique) {
    case 'nakedSingle':
      return `Naked single: only ${numbers} fits here`
    case 'hiddenSingle':
      return `Hidden single: only place for ${numbers} in ${place}`
    case 'lockedCandidates':
      return `Locked candidates: ${numbers} of ${place} is in ${nameOf(sharedUnit ?? [])}`
    case 'nakedGroup':
      return `Naked ${['pair', 'triple', 'quad'][cells.length - 2]}: ${numbers} in ${place}`
    case 'hiddenPair':
      return `Hidden pair: ${numbers} in ${place}`
    case 'xWing':
      return `X-Wing: ${numbers} in ${place}`
  }
}

/** E.g. "row 1", "column 5" or "the top left box". */
function nameOf(unit: number[]): string {
  const row = ROWS.indexOf(unit)
  if (row !== -1) return `row ${row + 1}`
  const column = COLUMNS.indexOf(unit)
  if (column !== -1) return `column ${column + 1}`
  // The boxes come last in the units, from the top left one to the bottom right one.
  const box = UNITS.indexOf(unit) - 18
  if (box === 4) return 'the center box'
  const vertical = ['top', 'middle', 'bottom'][Math.floor(box / 3)]
  return `the ${vertical} ${['left', 'middle', 'right'][box % 3]} box`
}

/** E.g. "1, 2 and 3". */
function listOf(items: readonly (number | string)[]): string {
  if (items.length < 2) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

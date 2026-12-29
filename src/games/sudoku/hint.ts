// Explains the next digit that the solver finds, with only the steps that lead to it.

import { ALL_DIGITS, type Board, CELLS, COLUMNS, digitsOf, ROWS, UNITS } from './board'
import { type Step, stepsToNextDigit } from './solver'

export interface Hint {
  cell: number
  digit: number
  /** The techniques in the order they are used. The last one gives the digit. */
  steps: string[]
}

/** The next digit for a board without mistakes, or undefined if the solver finds none. */
export function hintFor(board: Board): Hint | undefined {
  const steps = stepsToNextDigit(board)
  const last = steps.at(-1)
  const cell = last?.cells[0]
  if (!last || cell === undefined) return undefined
  const [digit = 0] = digitsOf(last.digits)
  return { cell, digit, steps: neededSteps(steps).map(describe) }
}

/**
 * Leaves out the steps that the last one does not build on. The solver crosses off whatever it can,
 * all over the board, and most of that has nothing to do with the digit it finds in the end.
 *
 * This goes backwards from the last step and collects what has to be crossed off for it. A step
 * that crossed off any of that is needed, and so is all that it builds on itself.
 */
function neededSteps(steps: Step[]): Step[] {
  /** For each cell, the digits that have to be crossed off. */
  const required = CELLS.map(() => 0)
  const needed: Step[] = []
  for (const step of steps.toReversed()) {
    const isLast = needed.length === 0
    if (!isLast && !step.removed.some(({ cell, digits }) => (required[cell] ?? 0) & digits))
      continue
    needed.unshift(step)
    const { cells, digits } = conditionOf(step)
    for (const cell of cells) required[cell] = (required[cell] ?? 0) | digits
  }
  return needed
}

/** What a step builds on: none of the digits is possible in any of the cells. */
function conditionOf({ technique, digits, cells, units }: Step): Pick<Step, 'cells' | 'digits'> {
  // The cells can hold nothing but the digits, so all others are crossed off in them.
  if (technique === 'nakedSingle' || technique === 'nakedGroup') {
    return { cells, digits: ALL_DIGITS & ~digits }
  }
  // The digits fit nowhere else in the units, so they are crossed off in the other cells.
  return { cells: units.flat().filter((cell) => !cells.includes(cell)), digits }
}

/** The step in words, e.g. "Naked pair: 1 and 6 in row 1". */
function describe({ technique, digits, cells, units, sharedUnit }: Step): string {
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

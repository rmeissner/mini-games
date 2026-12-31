// The board of the game page: the 81 cells, and what belongs to a position on it.

import { createButton } from '../../../dom'
import { bitOf, CELLS, conflictsOf, DIGITS, digitsOf } from '../model/board'
import { type Game, isClue } from '../model/game'
import type { HintStep } from '../model/hint'

/** Row and column steps of the arrow keys. */
const ARROWS = new Map([
  ['ArrowUp', [-1, 0]],
  ['ArrowDown', [1, 0]],
  ['ArrowLeft', [0, -1]],
  ['ArrowRight', [0, 1]],
])

export interface BoardView {
  /** The buttons of the cells. What happens when one is used is up to the caller. */
  cells: HTMLButtonElement[]
  /** Draws the game, with the selected cell, the wrong cells to mark and the step of a hint. */
  render(
    game: Game,
    selected: number | undefined,
    marked: readonly number[],
    step: HintStep | undefined,
  ): void
}

export function createBoard(element: HTMLElement): BoardView {
  const cells = CELLS.map(() => createButton('cell'))
  element.replaceChildren(...cells)

  function render(
    game: Game,
    selected: number | undefined,
    marked: readonly number[],
    step: HintStep | undefined,
  ): void {
    const conflicts = new Set(conflictsOf(game.values))
    cells.forEach((button, cell) => {
      renderCell(button, game, cell, marked.includes(cell), conflicts.has(cell), step)
      button.ariaCurrent = cell === selected ? 'true' : null
      // Only one cell is reached with the Tab key, the arrow keys move from there.
      button.tabIndex = cell === (selected ?? 0) ? 0 : -1
    })
  }

  return { cells, render }
}

/** E.g. "Row 1, column 3" for the third cell. */
export function positionOf(cell: number): string {
  return `Row ${Math.floor(cell / 9) + 1}, column ${(cell % 9) + 1}`
}

/**
 * The cell that an arrow key moves to from the given one, stopping at the edges. The first cell if
 * none is selected. Nothing for other keys.
 */
export function neighbour(cell: number | undefined, key: string): number | undefined {
  const step = ARROWS.get(key)
  if (!step) return undefined
  if (cell === undefined) return 0
  const [rows = 0, columns = 0] = step
  const row = Math.min(Math.max(Math.floor(cell / 9) + rows, 0), 8)
  const column = Math.min(Math.max((cell % 9) + columns, 0), 8)
  return row * 9 + column
}

/** Shows the content of one cell, and describes it for screen readers. */
function renderCell(
  button: HTMLButtonElement,
  game: Game,
  cell: number,
  wrong: boolean,
  conflict: boolean,
  step: HintStep | undefined,
): void {
  const value = game.values[cell] ?? 0
  const clue = isClue(game, cell)

  // Notes show only while the cell is empty.
  const notes = value === 0 ? (game.notes[cell] ?? 0) : 0

  if (notes) button.replaceChildren(createNotes(notes, cell, step))
  else button.textContent = value === 0 ? '' : String(value)
  button.classList.toggle('clue', clue)
  button.classList.toggle('wrong', wrong)
  button.classList.toggle('conflict', conflict)
  const inPattern = step?.pattern.includes(cell) === true
  const affected = step?.affected.includes(cell) === true
  button.classList.toggle('hint-area', step?.area.includes(cell) === true)
  button.classList.toggle('hint-affected', affected)
  button.classList.toggle('hint-pattern', inPattern)
  // A clue is never wrong, but like an entered number it can be in conflict.
  const kind = `${clue ? ', clue' : ''}${wrong ? ', wrong' : ''}${conflict ? ', conflict' : ''}`
  const noted = notes ? `, notes ${digitsOf(notes).join(', ')}` : ''
  const crossedOff = digitsOf(step?.crossedOff[cell] ?? 0).join(', ')
  const hinted = `${inPattern ? ', part of the hint' : ''}${affected ? `, cross off ${crossedOff}` : ''}`
  button.ariaLabel = `${positionOf(cell)}: ${value || 'empty'}${kind}${noted}${hinted}`
}

/**
 * A 3x3 grid in which every noted digit has its own fixed place. The digits that the step of a hint
 * is about stand out, and those that it crosses off are struck through.
 */
function createNotes(notes: number, cell: number, step: HintStep | undefined): HTMLElement {
  const crossedOff = step?.crossedOff[cell] ?? 0
  const hinted = step?.pattern.includes(cell) ? step.digits & ~crossedOff : 0
  const grid = document.createElement('span')
  grid.className = 'notes'
  for (const digit of DIGITS) {
    const place = document.createElement('span')
    place.textContent = notes & bitOf(digit) ? String(digit) : ''
    place.classList.toggle('hinted', (hinted & bitOf(digit)) !== 0)
    place.classList.toggle('crossed-off', (crossedOff & bitOf(digit)) !== 0)
    grid.append(place)
  }
  return grid
}

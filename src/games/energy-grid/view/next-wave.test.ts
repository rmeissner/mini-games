// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import { createArenaMatch } from '../arena'
import type { Match } from '../match'
import { type EnergyKind, ORDINARY, SPECIAL } from '../model/energy-kind'
import { DIAMOND } from '../model/map'
import { createSession } from '../session'
import { createNextWave } from './next-wave'

let button: HTMLButtonElement
let tooltip: HTMLElement
let render: ReturnType<typeof createNextWave>

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(indexHtml, 'text/html').body.innerHTML
  const board = find(document, '[data-board]')
  button = find<HTMLButtonElement>(board, '[data-next-wave]')
  tooltip = find(board, '[data-next-kinds]')
  render = createNextWave(board)
})

/** Shows a game whose next wave has these kinds, or one without waves. */
function show(nextKinds?: readonly EnergyKind[]): void {
  const waves = nextKinds && { number: 1, nextAt: 20, nextSpawns: [0], nextKinds }
  const newMatch = (): Match => ({ ...createArenaMatch(DIAMOND), waves })
  render(createSession({ newMatch, onChange: () => {} }).state)
}

function names(): (string | null)[] {
  return [...tooltip.querySelectorAll('span')].map(({ textContent }) => textContent)
}

it('shows an icon for each kind, also for an ordinary wave', () => {
  show([ORDINARY])
  expect(button.hidden).toBe(false)
  expect(button.querySelectorAll('svg')).toHaveLength(1)

  show([ORDINARY, SPECIAL.spark, SPECIAL.ghost])
  expect(button.querySelectorAll('svg')).toHaveLength(3)
  expect(button.textContent).toBe('')
})

it('says what the kinds do only when it is touched, until the next touch', () => {
  show([ORDINARY, SPECIAL.spark])
  expect(tooltip.hidden).toBe(true)

  button.click()
  expect(tooltip.hidden).toBe(false)
  expect(names()).toEqual(['Ordinary', 'Spark'])

  find(document, 'canvas').dispatchEvent(new Event('pointerdown', { bubbles: true }))
  expect(tooltip.hidden).toBe(true)
  button.click()
  button.click()
  expect(tooltip.hidden).toBe(true)
})

it('is hidden in a game without waves', () => {
  show([ORDINARY])
  button.click()
  show()

  expect(button.hidden).toBe(true)
  expect(tooltip.hidden).toBe(true)
})

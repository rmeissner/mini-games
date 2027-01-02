// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import { createArenaMatch } from '../arena'
import { DIAMOND, type GameMap, YOU } from '../model/map'
import { createSession, type Session } from '../session'
import { renderShieldButton } from './shield-button'

/** The diamond, in which your main node gets to level 5 for free, and the computer is idle. */
const MAP: GameMap = {
  ...DIAMOND,
  nodes: DIAMOND.nodes.map((node) =>
    node.owner === YOU
      ? { ...node, type: { ...node.type, upgradeCost: 0 } }
      : { ...node, type: { ...node.type, production: 0, sending: 0 } },
  ),
}
const YOUR_MAIN = 8

let button: HTMLButtonElement
let session: Session

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(indexHtml, 'text/html').body.innerHTML
  button = find<HTMLButtonElement>(document, '[data-shield]')
  session = createSession({
    newMatch: () => createArenaMatch(MAP),
    onChange: () => renderShieldButton(button, session.state),
  })
  session.press(YOUR_MAIN)
  session.release()
})

function unlock(): void {
  for (let level = 1; level < 5; level++) session.upgrade()
}

/** What the button shows: the time until the next shield, and how far it is charged. */
function shown(): [string | null, string] {
  const charge = button.style.getPropertyValue('--charge')
  return [find(button, '[data-wait]').textContent, charge]
}

it('appears once your main node is at level 5', () => {
  expect(button.hidden).toBe(true)
  unlock()

  expect(button).toMatchObject({ hidden: false, disabled: false })
  expect(shown()).toEqual(['', '100.0%'])
})

it('shows whether the next press casts the shield', () => {
  unlock()
  session.toggleShield()
  expect(button.getAttribute('aria-pressed')).toBe('true')
  session.press(YOUR_MAIN)
  expect(button.getAttribute('aria-pressed')).toBe('false')
})

it('charges until it can be used again', () => {
  unlock()
  session.toggleShield()
  session.press(YOUR_MAIN)
  expect(button.disabled).toBe(true)
  expect(shown()).toEqual(['1:00', '0.0%'])

  session.advance(15)
  expect(shown()).toEqual(['0:45', '25.0%'])
  session.advance(44.5)
  expect(shown()).toEqual(['0:01', '99.2%'])
  expect(button.disabled).toBe(true)
  session.advance(0.5)
  expect(shown()).toEqual(['', '100.0%'])
  expect(button.disabled).toBe(false)
})

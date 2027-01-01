// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import type { Page } from '../../../router'
import { LEVEL_1 } from '../model/level'
import { layoutBoard } from './layout'
import { setupEnergyGrid } from './page'

const SIZE = { left: 10, top: 60, width: 300, height: 500 }

/** The numbers that were drawn last, in the order of the nodes. */
let numbers: string[] = []

/** The frames that the app waits for, by their request. */
const frames = new Map<number, FrameRequestCallback>()
let requests = 0
let now = 0

/** Lets the screen show frames, 0.1 seconds apart. */
function wait(seconds: number): void {
  for (let frame = 0; frame < seconds * 10; frame++) {
    now += 100
    const due = [...frames.values()]
    frames.clear()
    for (const callback of due) callback(now)
  }
}

function doNothing(): void {}

/** happy-dom cannot draw, so this only notes the numbers. */
function fakeContext(): CanvasRenderingContext2D {
  const context = {
    clearRect() {
      numbers = []
    },
    fillText(text: string) {
      numbers.push(text)
    },
  }
  // Every other method does nothing.
  return new Proxy(context, {
    get: (target, name) => Reflect.get(target, name) ?? doNothing,
  }) as unknown as CanvasRenderingContext2D
}

function visit(hash: string): void {
  history.replaceState(null, '', hash)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

function textOf(selector: string): string | null {
  return find(document, `[data-page="energy-grid-level"] ${selector}`).textContent
}

function button(): HTMLElement {
  return find(document, '[data-pause]')
}

function dialog(): HTMLDialogElement {
  return find<HTMLDialogElement>(document, '[data-result]')
}

function typeChoice(): HTMLDialogElement {
  return find<HTMLDialogElement>(document, '[data-type-choice]')
}

/** Captures the node below your main node, fills it, and taps "Upgrade" for it. */
function openTypeChoice(): void {
  tap(8)
  tap(6)
  wait(16)
  tap(6)
  find(document, '[data-upgrade]').click()
}

/** Long enough for the computer to win against a player who does nothing. */
function lose(): void {
  wait(70)
}

function tap(node: number, init: PointerEventInit = {}): void {
  const center = layoutBoard(LEVEL_1.nodes, SIZE.width, SIZE.height).centers[node]
  if (!center) throw new Error(`Missing node: ${node}`)
  const event = new PointerEvent('pointerdown', {
    isPrimary: true,
    button: 0,
    clientX: SIZE.left + center.x,
    clientY: SIZE.top + center.y,
    ...init,
  })
  find(document, 'canvas').dispatchEvent(event)
}

describe('energy grid view', () => {
  let pages: Page[] = []

  beforeAll(() => {
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    document.body.innerHTML = page.body.innerHTML
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext())
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(SIZE as DOMRect)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++requests, callback)
      return requests
    })
    vi.stubGlobal('cancelAnimationFrame', (request: number) => frames.delete(request))
    // happy-dom lacks it, and the signs on the board need it.
    vi.stubGlobal('Path2D', class {})
    pages = setupEnergyGrid()
  })

  beforeEach(() => {
    visit('#energy-grid')
    visit('#energy-grid/level-1')
    wait(0.1)
  })

  it('names only pages that index.html has', () => {
    const missing = pages.filter(({ name }) => !document.querySelector(`[data-page="${name}"]`))

    expect(pages).toHaveLength(2)
    expect(missing).toEqual([])
  })

  it('leads from the start page to Level 1', () => {
    expect(document.querySelector('[data-page="start"] [href="#energy-grid"]')).not.toBeNull()
    expect(
      document.querySelector('[data-page="energy-grid"] [href="#energy-grid/level-1"]'),
    ).not.toBeNull()
  })

  it('shows the energy of all nodes at the start', () => {
    expect(numbers).toEqual(['10', '5', '5', '5', '10', '5', '5', '5', '10'])
  })

  it('sends energy when your node and then a neighbour are tapped', () => {
    tap(8)
    tap(6)
    wait(8)

    expect(Number(numbers[6])).toBeGreaterThan(0)
  })

  it.each([
    ['another mouse button', { button: 2 }],
    ['a second finger', { isPrimary: false }],
  ])('ignores %s', (_, init) => {
    tap(8, init)
    tap(6, init)
    wait(8)

    expect(numbers[6]).toBe('5')
  })

  it('disables Discharge until one of your nodes is selected', () => {
    const discharge = find<HTMLButtonElement>(document, '[data-discharge]')
    expect(discharge.disabled).toBe(true)

    tap(8)

    expect(discharge.disabled).toBe(false)
    expect(discharge.getAttribute('aria-pressed')).toBe('false')
  })

  it('sends all energy as one ball when Discharge and then a neighbour are tapped', () => {
    const discharge = find<HTMLButtonElement>(document, '[data-discharge]')
    tap(8)
    discharge.click()
    expect(discharge.getAttribute('aria-pressed')).toBe('true')

    tap(6)
    wait(0.1)

    // The number of the ball, then those of the nodes, of which yours is the last.
    expect(numbers).toHaveLength(10)
    expect(numbers[0]).toBe('10')
    expect(numbers.at(-1)).toBe('0')
    expect(discharge.getAttribute('aria-pressed')).toBe('false')
    expect(discharge.disabled).toBe(true)
  })

  it('enables Upgrade for a selected node with enough energy, and upgrades it', () => {
    const upgrade = find<HTMLButtonElement>(document, '[data-upgrade]')
    tap(8)
    expect(upgrade.disabled).toBe(true)

    // Long enough for your main node to be half full, which is enough.
    wait(3)
    expect(upgrade.disabled).toBe(false)
    upgrade.click()
    // Yours is the last node.
    expect(Number(numbers.at(-1))).toBeLessThan(10)

    tap(8)
    expect(upgrade.disabled).toBe(true)
  })

  it('offers the types of a full node, and stops the time meanwhile', () => {
    openTypeChoice()
    const time = textOf('[role="timer"]')
    wait(5)

    expect(typeChoice().open).toBe(true)
    const offered = [...typeChoice().querySelectorAll('[data-type] span')]
    expect(offered.map((name) => name.textContent)).toEqual(['Defense', 'Cannon', 'Shield', 'Link'])
    expect(textOf('[role="timer"]')).toBe(time)
  })

  it('upgrades to the chosen type, and goes on', () => {
    openTypeChoice()
    const time = textOf('[role="timer"]')
    find(typeChoice(), '[data-type="cannon"]').click()
    wait(2)

    expect(typeChoice().open).toBe(false)
    expect(textOf('[role="timer"]')).not.toBe(time)
  })

  it.each([
    ['with Cancel', () => find(typeChoice(), '[data-cancel]').click()],
    // As Escape does it.
    ['when the pop-up is closed', () => typeChoice().close()],
  ])('goes on without an upgrade %s', (_, end) => {
    openTypeChoice()
    const time = textOf('[role="timer"]')
    end()
    wait(2)

    expect(typeChoice().open).toBe(false)
    expect(textOf('[role="timer"]')).not.toBe(time)
    // The node is still full, so it can be upgraded after all.
    tap(6)
    expect(find<HTMLButtonElement>(document, '[data-upgrade]').disabled).toBe(false)
  })

  it('closes the choice of a type when the level is left', () => {
    openTypeChoice()
    visit('#energy-grid')

    expect(typeChoice().open).toBe(false)
  })

  it('shows Link for a link tower only, which links and ends the link', () => {
    const link = find<HTMLButtonElement>(document, '[data-link]')
    openTypeChoice()
    find(typeChoice(), '[data-type="link"]').click()
    tap(8)
    expect(link.hidden).toBe(true)
    // Stops your main node from sending, so that it fills up.
    tap(6)

    tap(6)
    expect(link.hidden).toBe(false)
    link.click()
    expect(link.getAttribute('aria-pressed')).toBe('true')
    tap(8)
    expect(link.hidden).toBe(true)
    wait(10)
    // More than your main node holds without a link. Yours is the last node.
    expect(Number(numbers.at(-1))).toBeGreaterThan(30)

    tap(6)
    link.click()
    tap(8)
    wait(0.1)
    expect(numbers.at(-1)).toBe('30')
  })

  it('shows the time that the game has run', () => {
    wait(75)

    // The game is over by then, so the time has stopped.
    expect(textOf('[role="timer"]')).toMatch(/^0:5\d$/)
  })

  it('covers the board while paused', () => {
    wait(3)
    button().click()
    wait(5)

    expect(numbers).toEqual(['Paused'])
    expect(textOf('[role="timer"]')).toBe('0:03')
    expect(button().textContent).toBe('Continue')

    button().click()
    // The nine nodes.
    expect(numbers).toHaveLength(9)
    expect(button().textContent).toBe('Pause')
  })

  it('pauses when the app goes to the background, and stays paused', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    wait(1)

    expect(numbers).toEqual(['Paused'])
    hidden.mockRestore()
  })

  it('shows the result when the computer wins', () => {
    lose()

    expect(dialog().open).toBe(true)
    expect(textOf('dialog h2')).toBe('You lost')
    expect(textOf('dialog p')).toBe('Time 0:51')
  })

  it.each([
    ['in the result', '[data-play-again]'],
    ['below the board, after the result was closed', '[data-pause]'],
  ])('starts a new game with Play again %s', (_, selector) => {
    lose()
    // As Escape does it.
    if (selector === '[data-pause]') dialog().close()
    expect(button().textContent).toBe('Play again')

    find(document, selector).click()

    expect(dialog().open).toBe(false)
    expect(textOf('[role="timer"]')).toBe('0:00')
    expect(numbers[8]).toBe('10')
    expect(button().textContent).toBe('Pause')
  })

  it('closes the result when the level is left', () => {
    lose()
    visit('#energy-grid')

    expect(dialog().open).toBe(false)
  })

  it('stops the time when the level is left', () => {
    visit('#energy-grid')

    expect(frames.size).toBe(0)
  })

  it('starts a new game each time the level is opened', () => {
    wait(3)
    expect(numbers[8]).not.toBe('10')

    visit('#energy-grid')
    visit('#energy-grid/level-1')
    wait(0.1)

    expect(numbers[8]).toBe('10')
  })
})

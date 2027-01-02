// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import type { Page } from '../../../router'
import { DIAMOND } from '../model/map'
import {
  loadBestWave,
  loadDifficulty,
  loadSavings,
  saveBestTime,
  saveBestWave,
} from '../model/storage'
import { layoutBoard, type Point } from './layout'
import { ENTRIES } from './map-list'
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
    createLinearGradient: () => ({ addColorStop: doNothing }),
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
  return find(document, `[data-page="energy-grid-game"] ${selector}`).textContent
}

function pauseButton(): HTMLButtonElement {
  return find<HTMLButtonElement>(document, '[data-pause]')
}

function playButton(): HTMLButtonElement {
  return find<HTMLButtonElement>(document, '[data-play]')
}

/** "Play again" below the board. */
function restartButton(): HTMLButtonElement {
  return find<HTMLButtonElement>(document, '[data-restart]')
}

/** The speed that the icon of the play button shows, as its number of triangles. */
function triangles(): number {
  return playButton().querySelectorAll('svg:not([hidden])').length
}

/** Whether the board shows that the game is paused. */
function isDimmed(): boolean {
  return find(document, 'canvas').classList.contains('paused')
}

function dialog(): HTMLDialogElement {
  return find<HTMLDialogElement>(document, '[data-result]')
}

function typeChoice(): HTMLDialogElement {
  return find<HTMLDialogElement>(document, '[data-type-choice]')
}

/** Captures the node below your main node, fills it, and taps "Upgrade" for it. */
function openTypeChoice(): void {
  drag(8, 6)
  wait(16)
  tap(6)
  find(document, '[data-upgrade]').click()
}

function choose(difficulty: string): void {
  find(document, `[data-difficulties] [value="${difficulty}"]`).click()
}

/** Long enough for the computer to win against a player who does nothing. */
function lose(): void {
  wait(70)
}

function centerOf(node: number): Point {
  const center = layoutBoard(DIAMOND, SIZE.width, SIZE.height).centers[node]
  if (!center) throw new Error(`Missing node: ${node}`)
  return center
}

/** Below all nodes. */
const EMPTY: Point = { x: 5, y: SIZE.height - 5 }

function pointer(type: string, { x, y }: Point, init: PointerEventInit = {}): void {
  const event = new PointerEvent(type, {
    isPrimary: true,
    button: 0,
    pointerId: 1,
    clientX: SIZE.left + x,
    clientY: SIZE.top + y,
    ...init,
  })
  find(document, 'canvas').dispatchEvent(event)
}

function tap(node: number): void {
  pointer('pointerdown', centerOf(node))
  pointer('pointerup', centerOf(node))
}

function drag(from: number, to: number, init: PointerEventInit = {}): void {
  pointer('pointerdown', centerOf(from), init)
  pointer('pointermove', centerOf(to), init)
  pointer('pointerup', centerOf(to), init)
}

describe('energy grid view', () => {
  let pages: Page[] = []

  beforeAll(() => {
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    document.body.innerHTML = page.body.innerHTML
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext())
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
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(SIZE as DOMRect)
    localStorage.clear()
    visit('#energy-grid')
    choose('normal')
    visit('#energy-grid/diamond')
    wait(0.1)
  })

  it('names only pages that index.html has', () => {
    const missing = pages.filter(({ name }) => !document.querySelector(`[data-page="${name}"]`))

    expect(pages).toHaveLength(3 + ENTRIES.length)
    expect(missing).toEqual([])
  })

  it('leads from the start page to all maps', () => {
    expect(document.querySelector('[data-page="start"] [href="#energy-grid"]')).not.toBeNull()
    const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-maps] a')]
    expect(links.map(({ textContent }) => textContent.trim())).toEqual(
      ENTRIES.map(({ name }) => name),
    )
    expect(links.map(({ hash }) => hash)).toEqual(pages.slice(3).map(({ hash }) => hash))
  })

  it('makes a new map each time Generated is opened, and plays the same one again', () => {
    const random = vi.spyOn(Math, 'random')
    /** The energies show which map it is, as the chance decides the number and order of nodes. */
    function openGenerated(chance: number): string[] {
      random.mockReturnValue(chance)
      visit('#energy-grid')
      visit('#energy-grid/generated')
      wait(0.1)
      return numbers
    }
    const first = openGenerated(0)
    const second = openGenerated(0.99)
    expect(textOf('h1')).toBe('Generated')
    expect(second).not.toEqual(first)

    random.mockReturnValue(0)
    wait(130)
    expect(dialog().open).toBe(true)
    find(document, '[data-play-again]').click()
    wait(0.1)
    expect(numbers).toEqual(second)
    random.mockRestore()
  })

  it('starts a new game on the map that is opened', () => {
    wait(5)
    visit('#energy-grid/intro')
    wait(0.1)

    expect(textOf('h1')).toBe('Intro')
    expect(textOf('[role="timer"]')).toBe('0:00')
    expect(numbers).toEqual(['10', '5', '5', '5', '5', '5', '5', '10'])

    lose()
    find(document, '[data-play-again]').click()
    wait(0.1)
    expect(numbers).toHaveLength(8)
  })

  it('plays on the chosen difficulty, and saves it', () => {
    // Long enough for the computer to win on normal, but not on easy.
    wait(54)
    expect(dialog().open).toBe(true)

    visit('#energy-grid')
    choose('easy')
    visit('#energy-grid/diamond')
    wait(54)

    expect(dialog().open).toBe(false)
    expect(loadDifficulty()).toBe('easy')
  })

  it('shows the energy of all nodes at the start', () => {
    expect(numbers).toEqual(['10', '5', '5', '5', '10', '5', '5', '5', '10'])
  })

  it('sends energy along a drag from your node to a neighbour', () => {
    drag(8, 6)
    wait(8)

    expect(Number(numbers[6])).toBeGreaterThan(0)
  })

  it('drags a route over each node that a fast finger crosses', () => {
    const vibrate = vi.fn()
    // Captures the node below your main node.
    drag(8, 6)
    wait(16)
    vi.stubGlobal('navigator', { vibrate })
    // The three nodes are on one line, so one move of the finger crosses the one in the middle.
    drag(8, 3)

    // Once at the node in the middle, and once at the end of the route.
    expect(vibrate).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['taps on your node and then a neighbour', () => [8, 6].forEach(tap)],
    ['a drag with another mouse button', () => drag(8, 6, { button: 2 })],
    ['a drag with a second finger', () => drag(8, 6, { isPrimary: false })],
    [
      'a drag that the browser takes over',
      () => {
        pointer('pointerdown', centerOf(8))
        pointer('pointermove', centerOf(6))
        pointer('pointercancel', centerOf(6))
        pointer('pointerup', centerOf(6))
      },
    ],
    [
      'a mouse that only hovers after a tap',
      () => {
        tap(8)
        pointer('pointermove', centerOf(6))
        pointer('pointerup', centerOf(6))
      },
    ],
  ])('sends nothing after %s', (_, act) => {
    act()
    wait(8)

    expect(numbers[6]).toBe('5')
  })

  it('stops sending after a drag into empty space', () => {
    drag(8, 6)
    pointer('pointerdown', centerOf(8))
    pointer('pointermove', EMPTY)
    pointer('pointerup', EMPTY)
    wait(8)

    expect(numbers[6]).toBe('5')
  })

  it('keeps sending after a tap at the edge of a node where the finger slips', () => {
    // So small that the finger leaves the area of the node.
    const small = new DOMRect(SIZE.left, SIZE.top, 120, 200)
    drag(8, 6)
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(small)
    const center = layoutBoard(DIAMOND, small.width, small.height).centers[8] as Point
    pointer('pointerdown', { x: center.x + 20, y: center.y })
    pointer('pointermove', { x: center.x + 26, y: center.y })
    pointer('pointerup', { x: center.x + 26, y: center.y })
    wait(5)

    // It would have collected 20 without sending.
    expect(Number(numbers.at(-1))).toBeLessThan(15)
  })

  it('has no button to discharge', () => {
    const buttons = [...document.querySelectorAll('[data-page="energy-grid-game"] .buttons button')]

    // The first one is for the shield, which has an icon instead.
    expect(buttons.map((each) => each.textContent?.trim())).toEqual([
      '',
      'Upgrade',
      'Link',
      'Play again',
    ])
  })

  it('sends all energy as one ball with a hold and then a drag to a neighbour', () => {
    pointer('pointerdown', centerOf(8))
    wait(0.5)
    pointer('pointermove', centerOf(6))
    pointer('pointerup', centerOf(6))
    wait(0.1)

    // The number of the ball, then those of the nodes, of which yours is the last.
    expect(numbers).toHaveLength(10)
    expect(numbers[0]).toBe('10')
    expect(numbers.at(-1)).toBe('0')
  })

  it('opens no menu while a finger is held, but does for a right click', () => {
    function menuPrevented(): boolean {
      const event = new MouseEvent('contextmenu', { cancelable: true })
      find(document, 'canvas').dispatchEvent(event)
      return event.defaultPrevented
    }

    pointer('pointerdown', centerOf(8))
    expect(menuPrevented()).toBe(true)
    pointer('pointerup', centerOf(8))
    expect(menuPrevented()).toBe(false)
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
    // The node is still selected and full, so it can be upgraded after all.
    expect(find<HTMLButtonElement>(document, '[data-upgrade]').disabled).toBe(false)
  })

  it('closes the choice of a type when the map is left', () => {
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
    pointer('pointerdown', centerOf(8))
    pointer('pointerup', EMPTY)

    tap(6)
    expect(link.hidden).toBe(false)
    link.click()
    expect(link.getAttribute('aria-pressed')).toBe('true')
    tap(8)
    expect(link.getAttribute('aria-pressed')).toBe('false')
    wait(10)
    // More than your main node holds without a link. Yours is the last node.
    expect(Number(numbers.at(-1))).toBeGreaterThan(30)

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

  it('slows the time while the finger is down on your node', () => {
    pointer('pointerdown', centerOf(8))
    wait(10)
    expect(textOf('[role="timer"]')).toBe('0:02')

    pointer('pointerup', centerOf(8))
    wait(3)
    expect(textOf('[role="timer"]')).toBe('0:05')
  })

  it('vibrates once as a drag reaches a neighbour', () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    drag(8, 6)

    expect(vibrate.mock.calls).toEqual([[10]])
  })

  it('still shows the board while paused, dimmed', () => {
    wait(3)
    const before = [...numbers]
    pauseButton().click()
    wait(5)

    // The nine nodes.
    expect(before).toHaveLength(9)
    expect(numbers).toEqual(before)
    expect(isDimmed()).toBe(true)
    expect(textOf('[role="timer"]')).toBe('0:03')
    expect(pauseButton().getAttribute('aria-pressed')).toBe('true')

    pauseButton().click()
    expect(isDimmed()).toBe(false)
    expect(pauseButton().getAttribute('aria-pressed')).toBe('false')
  })

  it('goes through the speeds with the play button, whose icon shows the speed', () => {
    expect(playButton().getAttribute('aria-label')).toBe('Speed: normal')
    expect(triangles()).toBe(2)

    playButton().click()
    expect(playButton().getAttribute('aria-label')).toBe('Speed: fast')
    expect(triangles()).toBe(3)
    wait(10.5)
    expect(textOf('[role="timer"]')).toBe('0:12')

    playButton().click()
    expect(playButton().getAttribute('aria-label')).toBe('Speed: slow')
    expect(triangles()).toBe(1)
    playButton().click()
    expect(triangles()).toBe(2)
  })

  it('goes on at the same speed with the play button during a pause', () => {
    pauseButton().click()
    expect(playButton().getAttribute('aria-label')).toBe('Continue')

    playButton().click()
    expect(isDimmed()).toBe(false)
    expect(triangles()).toBe(2)
  })

  it('pauses when the app goes to the background, and stays paused', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    wait(1)

    expect(isDimmed()).toBe(true)
    hidden.mockRestore()
  })

  it('shows the result when the computer wins', () => {
    lose()

    expect(dialog().open).toBe(true)
    expect(textOf('dialog h2')).toBe('You lost')
    expect(textOf('[data-achieved]')).toBe('Time 0:51')
    expect(textOf('[data-new-best]')).toBe('')
    expect(textOf('[data-previous-best]')).toBe('')
  })

  it('shows the best time of the chosen difficulty, in the list of maps and in the result', () => {
    saveBestTime('diamond', 'normal', 162)
    lose()
    expect(textOf('[data-previous-best]')).toBe('Best time 2:42')

    visit('#energy-grid')
    const best = find(document, '[href="#energy-grid/diamond"] small')
    expect(best.textContent).toBe('Best 2:42')

    choose('hard')
    expect(best.textContent).toBe('')
  })

  it.each([
    ['in the result', '[data-play-again]'],
    ['below the board, after the result was closed', '[data-restart]'],
  ])('starts a new game with Play again %s', (_, selector) => {
    lose()
    // As Escape does it.
    if (selector === '[data-restart]') dialog().close()
    expect(restartButton().hidden).toBe(false)
    expect([pauseButton().disabled, playButton().disabled]).toEqual([true, true])

    find(document, selector).click()

    expect(dialog().open).toBe(false)
    expect(textOf('[role="timer"]')).toBe('0:00')
    expect(numbers[8]).toBe('10')
    expect(restartButton().hidden).toBe(true)
    expect([pauseButton().disabled, playButton().disabled]).toEqual([false, false])
  })

  it('closes the result when the map is left', () => {
    lose()
    visit('#energy-grid')

    expect(dialog().open).toBe(false)
  })

  it('opens Survival Mode, and shows the wave and the time until the next one', () => {
    find(document, '[href="#energy-grid/survival"]')
    visit('#energy-grid/survival')
    wait(0.2)
    expect(textOf('h1')).toBe('Survival Mode')
    expect(textOf('[role="timer"]')).toBe('First wave 0:15')
    expect(numbers.at(-1)).toBe('+0')

    wait(16)
    expect(textOf('[role="timer"]')).toBe('Wave 1 · 0:14')
  })

  it('shows the last wave at the end of Survival Mode, and the best one from before', () => {
    saveBestWave(3)
    visit('#energy-grid/survival')
    wait(400)
    const wave = loadBestWave()

    expect(dialog().open).toBe(true)
    expect(textOf('dialog h2')).toBe(`You reached wave ${wave}`)
    expect(textOf('[role="timer"]')).toBe(`Wave ${wave}`)
    expect(textOf('[data-achieved]')).toMatch(/^Energy collected: \d+$/)
    expect(textOf('[data-new-best]')).toBe('New best wave!')
    expect(textOf('[data-previous-best]')).toBe('Previous best 3')

    visit('#energy-grid')
    expect(find(document, '[data-survival] small').textContent).toBe(`Best wave ${wave}`)
    const { energy } = loadSavings()
    expect(energy).toBeGreaterThan(0)
    expect(find(document, '[data-power-ups] small').textContent).toBe(String(energy))
  })

  it('leads from the result to the power-ups only in Survival Mode', () => {
    lose()
    expect(find(dialog(), '[data-power-ups]').hidden).toBe(true)

    visit('#energy-grid/survival')
    wait(400)
    expect(find(dialog(), '[data-power-ups]').hidden).toBe(false)
  })

  it('stops the time when the map is left', () => {
    visit('#energy-grid')

    expect(frames.size).toBe(0)
  })

  it('starts a new game each time the map is opened', () => {
    wait(3)
    expect(numbers[8]).not.toBe('10')

    visit('#energy-grid')
    visit('#energy-grid/diamond')
    wait(0.1)

    expect(numbers[8]).toBe('10')
  })
})

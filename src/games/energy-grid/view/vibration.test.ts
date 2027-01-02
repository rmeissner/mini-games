import { afterEach, describe, expect, it, vi } from 'vitest'
import { createArenaMatch } from '../arena'
import { DIAMOND, type GameMap, YOU } from '../model/map'
import { createSession, type Session } from '../session'
import { createVibration } from './vibration'

// Nodes of the diamond.
const YOUR_MAIN = 8
const LEFT = 6
const RIGHT = 7
const FAR = 1

/** The diamond, in which you also own the node on the left, so that a route can go on from it. */
const ROUTE_MAP: GameMap = {
  ...DIAMOND,
  nodes: DIAMOND.nodes.map((node, index) => (index === LEFT ? { ...node, owner: YOU } : node)),
}

/** A session whose drags are followed, and the calls of the vibration of the device. */
function followed(map: GameMap = DIAMOND): { session: Session; vibrate: ReturnType<typeof vi.fn> } {
  const vibrate = vi.fn()
  vi.stubGlobal('navigator', { vibrate })
  const follow = createVibration()
  const session: Session = createSession({
    newMatch: () => createArenaMatch(map),
    onChange: () => follow(session.state),
  })
  return { session, vibrate }
}

describe('energy grid vibration', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['a neighbour', [LEFT], 1],
    ['an empty place', [null], 0],
    ['the node itself', [YOUR_MAIN], 0],
    ['a node that is not connected', [FAR], 0],
    ['a neighbour that it stays on', [LEFT, LEFT], 1],
    ['one neighbour and then another', [LEFT, RIGHT], 2],
    ['a neighbour again after leaving it', [LEFT, null, LEFT], 2],
  ])('counts the reached nodes of a drag to %s', (_, way, times) => {
    const { session, vibrate } = followed()
    session.press(YOUR_MAIN)
    for (const node of way) session.dragTo(node)
    // Neither a short time, too short for the ring, nor the end of the drag adds one.
    session.advance(0.1)
    session.release()

    expect(vibrate).toHaveBeenCalledTimes(times)
  })

  it.each([
    ['on along a route', [LEFT, 3], 2],
    ['back along a route', [LEFT, 3, LEFT], 3],
    ['into empty space and back to the end of a route', [LEFT, 3, null, 3], 3],
    ['to a node that is not connected and back', [LEFT, FAR, LEFT], 2],
  ])('counts the reached nodes of a drag %s', (_, way, times) => {
    const { session, vibrate } = followed(ROUTE_MAP)
    session.press(YOUR_MAIN)
    for (const node of way) session.dragTo(node)

    expect(vibrate).toHaveBeenCalledTimes(times)
  })

  it('vibrates again in the next drag to the same node', () => {
    const { session, vibrate } = followed()
    for (let drag = 0; drag < 2; drag++) {
      session.press(YOUR_MAIN)
      session.dragTo(LEFT)
      session.release()
    }

    expect(vibrate.mock.calls).toEqual([[10], [10]])
  })

  it('vibrates once as the ring closes, and again at a node that is reached then', () => {
    const { session, vibrate } = followed()
    session.press(YOUR_MAIN)
    session.advance(0.25)
    expect(vibrate).not.toHaveBeenCalled()

    session.advance(0.25)
    session.advance(1)
    expect(vibrate.mock.calls).toEqual([[10]])

    session.dragTo(LEFT)
    expect(vibrate).toHaveBeenCalledTimes(2)
  })

  it('vibrates again as the ring of the next drag closes', () => {
    const { session, vibrate } = followed()
    for (let drag = 0; drag < 2; drag++) {
      session.press(YOUR_MAIN)
      session.advance(0.5)
      session.release()
    }

    expect(vibrate).toHaveBeenCalledTimes(2)
  })

  it('does nothing on a device that cannot vibrate', () => {
    vi.stubGlobal('navigator', {})
    const follow = createVibration()
    const session = createSession({ newMatch: () => createArenaMatch(DIAMOND) })
    session.press(YOUR_MAIN)
    session.dragTo(LEFT)

    expect(() => follow(session.state)).not.toThrow()
  })
})

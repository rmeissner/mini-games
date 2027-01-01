import { describe, expect, it, vi } from 'vitest'
import type { Game } from './model/game'
import { COMPUTER, type Level, YOU } from './model/level'
import { createSession, type Session } from './session'

// Nodes of Level 1.
const YOUR_MAIN = 8
const LEFT = 6
const RIGHT = 7
const FAR = 1
const THEIR_MAIN = 0

/** A session in which these nodes were tapped one after the other. */
function tapped(...nodes: (number | null)[]): Session {
  const session = createSession()
  for (const node of nodes) session.tap(node)
  return session
}

describe('energy grid session', () => {
  it('selects one of your nodes', () => {
    expect(tapped(YOUR_MAIN).state.selected).toBe(YOUR_MAIN)
  })

  it('sends to a connected node that is tapped next, and ends the selection', () => {
    const { state } = tapped(YOUR_MAIN, LEFT)

    expect(state.game.nodes[YOUR_MAIN]?.flow).toBe(LEFT)
    expect(state.selected).toBeUndefined()
  })

  it('changes the direction', () => {
    const { state } = tapped(YOUR_MAIN, LEFT, YOUR_MAIN, RIGHT)

    expect(state.game.nodes[YOUR_MAIN]?.flow).toBe(RIGHT)
  })

  it('stops sending when the same node is tapped again', () => {
    const { state } = tapped(YOUR_MAIN, LEFT, YOUR_MAIN, LEFT)

    expect(state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
  })

  it('sends to a connected node of your own instead of selecting it', () => {
    const session = tapped(YOUR_MAIN, LEFT)
    // Long enough to capture the neighbour.
    session.advance(20)
    session.tap(LEFT)
    session.tap(YOUR_MAIN)

    expect(session.state.game.nodes[LEFT]?.flow).toBe(YOUR_MAIN)
    expect(session.state.selected).toBeUndefined()
  })

  it('selects another node of yours that is not connected', () => {
    const level: Level = {
      nodes: [YOU, YOU].map((owner) => {
        return { column: 0, row: 0, main: true, capacity: 10, production: 1, owner, energy: 1 }
      }),
      paths: [],
    }
    const session = createSession({ level })
    session.tap(0)
    session.tap(1)

    expect(session.state.selected).toBe(1)
  })

  it.each([
    ['the selected node again', YOUR_MAIN],
    ['an empty place', null],
    ['a node that is not connected', FAR],
  ])('ends the selection with a tap on %s', (_, node) => {
    const { state } = tapped(YOUR_MAIN, node)

    expect(state.selected).toBeUndefined()
    expect(state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
  })

  it.each([
    ['a node of the computer', THEIR_MAIN],
    ['a neutral node', LEFT],
  ])('cannot use %s', (_, node) => {
    expect(tapped(node).state.selected).toBeUndefined()
  })

  it('ends the selection when the selected node is lost', () => {
    const node = { column: 0, row: 0, capacity: 10, production: 0 }
    const level: Level = {
      nodes: [
        { ...node, main: true, owner: YOU, energy: 5 },
        { ...node, main: false, owner: YOU, energy: 0 },
        { ...node, main: true, owner: COMPUTER, energy: 5 },
      ],
      paths: [[1, 2]],
    }
    const session = createSession({ level })
    session.tap(1)
    // Lets the computer make a move.
    const game = session.state.game as Game
    game.setFlow(COMPUTER, 2, 1)
    session.advance(6)

    expect(session.state.selected).toBeUndefined()
  })

  it('starts over with a new game', () => {
    const session = tapped(YOUR_MAIN, LEFT, YOUR_MAIN)
    session.advance(3)
    session.start()

    expect(session.state.selected).toBeUndefined()
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
    expect(session.state.game.balls).toEqual([])
  })

  it('reports every change', () => {
    const onChange = vi.fn()
    const session = createSession({ onChange })
    session.start()
    session.tap(YOUR_MAIN)
    session.advance(1)

    expect(onChange).toHaveBeenCalledTimes(3)
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { Game } from './model/game'
import { COMPUTER, choicesOf, type Level, type NodeType, YOU } from './model/level'
import { createSession, type Session } from './session'

// Nodes of Level 1.
const YOUR_MAIN = 8
const LEFT = 6
const RIGHT = 7
const FAR = 1
const THEIR_MAIN = 0

const PRODUCING: NodeType = {
  capacity: 10,
  production: 1,
  sending: 2,
  kept: 0.5,
  maxLevel: 5,
  boost: 0.2,
  armor: 0.1,
  upgradeCost: 1,
  kind: 'basic',
  dischargeSpeed: 1,
  shield: false,
  link: false,
  choices: [],
}
const IDLE: NodeType = { ...PRODUCING, production: 0 }

/** A level that you win by sending from your node 0 to the node 1 of the computer. */
const EASY_LEVEL: Level = {
  nodes: [
    { column: 0, row: 0, main: true, type: PRODUCING, owner: YOU, energy: 5 },
    { column: 0, row: 1, main: true, type: IDLE, owner: COMPUTER, energy: 0 },
  ],
  paths: [[0, 1]],
}

/** A level in which your node 0 runs empty when it sends. The computer cannot reach it. */
const EMPTYING_LEVEL: Level = {
  nodes: [
    { column: 0, row: 0, main: true, type: IDLE, owner: YOU, energy: 5 },
    { column: 0, row: 1, main: false, type: IDLE, owner: null, energy: 0 },
    { column: 0, row: 2, main: true, type: IDLE, owner: COMPUTER, energy: 5 },
  ],
  paths: [[0, 1]],
}

function won(): Session {
  const session = createSession({ level: EASY_LEVEL })
  session.tap(0)
  session.tap(1)
  session.advance(8)
  return session
}

/** EASY_LEVEL with a full third node of yours, which has types to choose from. */
const CHOICE_LEVEL: Level = {
  ...EASY_LEVEL,
  nodes: [
    ...EASY_LEVEL.nodes,
    {
      column: 1,
      row: 0,
      main: false,
      type: { ...PRODUCING, choices: choicesOf(PRODUCING) },
      owner: YOU,
      energy: 10,
    },
  ],
}

/** A session in which you are choosing the type of the third node. */
function choosing(): Session {
  const session = createSession({ level: CHOICE_LEVEL })
  session.tap(2)
  session.upgrade()
  return session
}

function cannonOf(session: Session): NodeType {
  const cannon = session.state.game.nodes[2]?.type.choices.find(({ kind }) => kind === 'cannon')
  if (!cannon) throw new Error('No cannon to choose')
  return cannon
}

/**
 * A level in which your node 2 can link. It is next to your main node 0, and to the node 1 of the
 * computer.
 */
const LINK_LEVEL: Level = {
  nodes: [
    ...EASY_LEVEL.nodes,
    { column: 1, row: 0, main: false, type: { ...PRODUCING, link: true }, owner: YOU, energy: 5 },
  ],
  paths: [
    [0, 2],
    [1, 2],
  ],
}

/** A session in which the next tap links your node 2. */
function linking(): Session {
  const session = createSession({ level: LINK_LEVEL })
  session.tap(2)
  session.toggleLink()
  return session
}

/** A session in which your main node is about to be discharged. */
function discharging(): Session {
  const session = tapped(YOUR_MAIN)
  session.toggleDischarge()
  return session
}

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
        return { column: 0, row: 0, main: true, type: PRODUCING, owner, energy: 1 }
      }),
      paths: [],
    }
    const session = createSession({ level })
    session.tap(0)
    session.toggleDischarge()
    session.tap(1)

    expect(session.state.selected).toBe(1)
    expect(session.state.mode).toBe('send')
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
    const node = { column: 0, row: 0, type: IDLE }
    const level: Level = {
      nodes: [
        { ...node, main: true, owner: YOU, energy: 5 },
        { ...node, main: false, owner: YOU, energy: 1 },
        { ...node, main: true, owner: COMPUTER, energy: 5 },
      ],
      paths: [[1, 2]],
    }
    const session = createSession({ level })
    session.tap(1)
    session.toggleDischarge()
    // Lets the computer make a move.
    const game = session.state.game as Game
    game.setFlow(COMPUTER, 2, 1)
    session.advance(6)

    expect(session.state.selected).toBeUndefined()
    expect(session.state.mode).toBe('send')
  })

  it('turns discharging on and off again, and keeps the selection', () => {
    const session = discharging()
    expect(session.state.mode).toBe('discharge')

    session.toggleDischarge()
    expect(session.state.mode).toBe('send')
    expect(session.state.selected).toBe(YOUR_MAIN)
  })

  it.each([
    ['no node is selected', []],
    ['the selected node has no energy', [0, 1, 0]],
  ])('cannot turn discharging on while %s', (_, nodes) => {
    const session = createSession({ level: EMPTYING_LEVEL })
    for (const node of nodes) session.tap(node)
    session.advance(5)
    session.toggleDischarge()

    expect(session.state.mode).toBe('send')
  })

  it('discharges into a connected node that is tapped next, only once', () => {
    const session = discharging()
    session.tap(LEFT)

    expect(session.state.game.balls).toMatchObject([{ energy: 15, to: LEFT }])
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
    expect(session.state.selected).toBeUndefined()
    expect(session.state.mode).toBe('send')
  })

  it('discharges nothing once the node has sent its energy, and keeps where it sends to', () => {
    const session = createSession({ level: EMPTYING_LEVEL })
    for (const node of [0, 1, 0]) session.tap(node)
    session.toggleDischarge()
    session.advance(5)
    const balls = session.state.game.balls.length
    session.tap(1)

    expect(session.state.game.balls).toHaveLength(balls)
    expect(session.state.game.nodes[0]?.flow).toBe(1)
    expect(session.state.selected).toBeUndefined()
    expect(session.state.mode).toBe('send')
  })

  it.each([
    ['the selected node again', YOUR_MAIN],
    ['an empty place', null],
    ['a node that is not connected', FAR],
  ])('ends discharging with a tap on %s', (_, node) => {
    const session = discharging()
    session.tap(node)

    expect(session.state.mode).toBe('send')
    expect(session.state.game.balls).toEqual([])
  })

  it('ends discharging with a pause and with a new game', () => {
    const paused = discharging()
    paused.pause()
    const restarted = discharging()
    restarted.start()

    expect(paused.state.mode).toBe('send')
    expect(restarted.state.mode).toBe('send')
  })

  it('turns linking on and off again, and keeps the selection', () => {
    const session = linking()
    expect(session.state.mode).toBe('link')

    session.toggleLink()
    expect(session.state).toMatchObject({ mode: 'send', selected: 2 })
  })

  it('cannot turn linking on for a node that cannot link', () => {
    const session = tapped(YOUR_MAIN)
    session.toggleLink()

    expect(session.state.mode).toBe('send')
  })

  it('turns linking off when discharging is turned on, and the other way around', () => {
    const session = linking()
    session.toggleDischarge()
    expect(session.state.mode).toBe('discharge')

    session.toggleLink()
    expect(session.state.mode).toBe('link')
  })

  it('links to a node that is tapped next, and ends the link the same way', () => {
    const session = linking()
    session.tap(0)

    expect(session.state.game.nodes[2]).toMatchObject({ linkedTo: 0, flow: null })
    expect(session.state).toMatchObject({ mode: 'send', selected: undefined })

    session.tap(2)
    session.toggleLink()
    session.tap(0)

    expect(session.state.game.nodes[2]?.linkedTo).toBeNull()
  })

  it('neither links nor sends with a tap on a node that cannot be linked', () => {
    const session = linking()
    session.tap(1)

    expect(session.state.game.nodes[2]).toMatchObject({ linkedTo: null, flow: null })
    expect(session.state).toMatchObject({ mode: 'send', selected: undefined })
  })

  it('upgrades the selected full node, and ends the selection', () => {
    const session = createSession()
    // Long enough to fill your main node.
    session.advance(16)
    session.tap(YOUR_MAIN)
    session.upgrade()

    expect(session.state.game.nodes[YOUR_MAIN]).toMatchObject({ level: 2, energy: 15 })
    expect(session.state.selected).toBeUndefined()
  })

  it('does not upgrade a node with too little energy, and keeps it selected', () => {
    const session = tapped(YOUR_MAIN)
    // The first upgrade uses up all its energy.
    session.upgrade()
    session.tap(YOUR_MAIN)
    session.upgrade()

    expect(session.state.game.nodes[YOUR_MAIN]?.level).toBe(2)
    expect(session.state.selected).toBe(YOUR_MAIN)
  })

  it('does not upgrade while paused', () => {
    const session = createSession()
    session.advance(16)
    session.tap(YOUR_MAIN)
    session.pause()
    session.upgrade()

    expect(session.state.game.nodes[YOUR_MAIN]?.level).toBe(1)
  })

  it('does not upgrade after the end', () => {
    const full = { column: 1, row: 0, main: false, type: PRODUCING, owner: YOU, energy: 10 }
    const session = createSession({ level: { ...EASY_LEVEL, nodes: [...EASY_LEVEL.nodes, full] } })
    session.tap(0)
    session.tap(1)
    session.advance(8)
    session.tap(2)
    session.upgrade()

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.game.nodes[2]?.level).toBe(1)
  })

  it('opens the choice of a type instead of upgrading, and ends the selection', () => {
    const { state } = choosing()

    expect(state.choosing).toBe(2)
    expect(state.selected).toBeUndefined()
    expect(state.game.nodes[2]?.level).toBe(1)
  })

  it('lets no time pass and ignores taps while a type is chosen', () => {
    const session = choosing()
    session.advance(10)
    session.tap(0)

    expect(session.state.time).toBe(0)
    expect(session.state.selected).toBeUndefined()
  })

  it('upgrades to the chosen type, and goes on', () => {
    const session = choosing()
    session.choose(cannonOf(session))
    session.advance(1)

    expect(session.state.choosing).toBeUndefined()
    expect(session.state.game.nodes[2]).toMatchObject({ level: 2, type: { kind: 'cannon' } })
    expect(session.state.time).toBeCloseTo(1)
  })

  it('cancels the choice without an upgrade, and goes on', () => {
    const session = choosing()
    const cannon = cannonOf(session)
    session.cancelChoice()
    // Does nothing without an open choice.
    session.choose(cannon)
    session.advance(1)

    expect(session.state.choosing).toBeUndefined()
    expect(session.state.game.nodes[2]?.level).toBe(1)
    expect(session.state.time).toBeCloseTo(1)
  })

  it.each([
    ['choosing', (session: Session) => session.choose(cannonOf(session))],
    ['cancelling', (session: Session) => session.cancelChoice()],
  ])('keeps the choice open in a pause, and stays paused after %s', (_, end) => {
    const session = choosing()
    session.pause()
    expect(session.state.choosing).toBe(2)

    end(session)
    session.advance(1)

    expect(session.state).toMatchObject({ paused: true, time: 0, choosing: undefined })
  })

  it('ends the choice with a new game', () => {
    const session = choosing()
    session.start()

    expect(session.state.choosing).toBeUndefined()
  })

  it('opens no choice after the end', () => {
    const session = createSession({ level: CHOICE_LEVEL })
    session.tap(0)
    session.tap(1)
    session.advance(8)
    session.tap(2)
    session.upgrade()

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.choosing).toBeUndefined()
  })

  it('starts over with a new game', () => {
    const session = tapped(YOUR_MAIN, LEFT, YOUR_MAIN)
    session.advance(3)
    session.start()

    expect(session.state.selected).toBeUndefined()
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
    expect(session.state.game.balls).toEqual([])
  })

  it('lets the computer move every 2 seconds', () => {
    const session = createSession()
    const game = session.state.game as Game

    // The computer sends to the first of two equal nodes.
    for (let move = 0; move < 2; move++) {
      game.setFlow(COMPUTER, THEIR_MAIN, 2)
      session.advance(1.9)
      expect(game.nodes[THEIR_MAIN]?.flow).toBe(2)

      session.advance(0.1)
      expect(game.nodes[THEIR_MAIN]?.flow).toBe(1)
    }
  })

  it('plays the same game however long the frames are', () => {
    const short = createSession()
    const long = createSession()
    for (let frame = 0; frame < 300; frame++) short.advance(0.1)
    long.advance(30)

    expect(short.state.game.nodes).toEqual(long.state.game.nodes)
    expect(short.state.game.balls).toEqual(long.state.game.balls)
    expect(short.state.time).toBeCloseTo(long.state.time)
  })

  it('offers where balls met, also if the computer moves within a frame', () => {
    const type = { ...PRODUCING, capacity: 30 }
    const node = { column: 0, row: 0, main: true, type, energy: 10 }
    const level: Level = {
      nodes: [
        { ...node, owner: YOU },
        { ...node, owner: COMPUTER },
      ],
      paths: [[0, 1]],
    }
    const short = createSession({ level })
    const long = createSession({ level })
    for (const session of [short, long]) {
      session.tap(0)
      session.tap(1)
    }

    const meetings = []
    for (let frame = 0; frame < 100; frame++) {
      short.advance(0.1)
      meetings.push(...short.state.meetings)
    }
    long.advance(10)

    expect(meetings.length).toBeGreaterThan(1)
    expect(long.state.meetings).toEqual(meetings)
  })

  it('stands still while paused, and goes on after that', () => {
    const session = tapped(YOUR_MAIN)
    session.pause()
    const nodes = structuredClone(session.state.game.nodes)
    session.advance(10)
    session.tap(YOUR_MAIN)

    expect(session.state.selected).toBeUndefined()
    expect(session.state.time).toBe(0)
    expect(session.state.game.nodes).toEqual(nodes)

    session.resume()
    session.advance(3)
    expect(session.state.time).toBeCloseTo(3)
  })

  it('shows that you won, and stops the time', () => {
    const session = won()
    const { time } = session.state
    session.advance(5)

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.resultOpen).toBe(true)
    expect(session.state.time).toBe(time)
  })

  it('shows that you lost when you do nothing', () => {
    const session = createSession()
    session.advance(70)

    expect(session.state.game.winner).toBe(COMPUTER)
    expect(session.state.resultOpen).toBe(true)
  })

  it('cannot pause a finished game, and keeps it after the result is closed', () => {
    const session = won()
    session.closeResult()
    session.pause()
    session.advance(1)

    expect(session.state.resultOpen).toBe(false)
    expect(session.state.paused).toBe(false)
  })

  it.each([
    ['a pause', 1],
    ['the end', 60],
  ])('starts a new game after %s', (_, seconds) => {
    const session = createSession()
    session.advance(seconds)
    // Does nothing at the end.
    session.pause()
    session.start()

    expect(session.state).toMatchObject({ time: 0, paused: false, resultOpen: false })
    expect(session.state.game.winner).toBeNull()
    // The computer waits 2 seconds again.
    session.advance(1.9)
    expect(session.state.game.nodes[THEIR_MAIN]?.flow).toBeNull()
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

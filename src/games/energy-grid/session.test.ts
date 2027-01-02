// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Difficulty } from './model/difficulty'
import type { Game } from './model/game'
import {
  COMPUTER,
  COMPUTERS,
  choicesOf,
  DIAMOND,
  type GameMap,
  MAPS,
  type NodeType,
  YOU,
} from './model/map'
import { SPEEDS, type Speed } from './model/speed'
import { loadBestTime, saveBestTime, saveSpeed } from './model/storage'
import { createSession, type Session, yourShield } from './session'

// Nodes of the diamond.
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

/** A map that you win by sending from your node 0 to the node 1 of the computer. */
const EASY_MAP: GameMap = {
  id: 'test',
  name: 'Test',
  nodes: [
    { column: 0, row: 0, main: true, type: PRODUCING, owner: YOU, energy: 5 },
    { column: 0, row: 1, main: true, type: IDLE, owner: COMPUTER, energy: 0 },
  ],
  paths: [[0, 1]],
}

/** A map in which your node 0 runs empty when it sends. The computer cannot reach it. */
const EMPTYING_MAP: GameMap = {
  id: 'test',
  name: 'Test',
  nodes: [
    { column: 0, row: 0, main: true, type: IDLE, owner: YOU, energy: 5 },
    { column: 0, row: 1, main: false, type: IDLE, owner: null, energy: 0 },
    { column: 0, row: 2, main: true, type: IDLE, owner: COMPUTER, energy: 5 },
  ],
  paths: [[0, 1]],
}

/** The diamond, in which you also own the nodes 1, 3, 4, 6 and 7. */
const NETWORK_MAP: GameMap = {
  ...DIAMOND,
  nodes: DIAMOND.nodes.map((node, index) =>
    [1, 3, 4, LEFT, RIGHT].includes(index) ? { ...node, owner: YOU } : node,
  ),
}

/** Your main node 0 gets to level 5 for free. It has a path to your node 1, and that one to 2. */
const SHIELD_MAP: GameMap = {
  id: 'test',
  name: 'Test',
  nodes: [
    { column: 0, row: 0, main: true, type: { ...IDLE, upgradeCost: 0 }, owner: YOU, energy: 5 },
    { column: 0, row: 1, main: false, type: IDLE, owner: YOU, energy: 5 },
    { column: 0, row: 2, main: false, type: IDLE, owner: null, energy: 0 },
    { column: 0, row: 3, main: true, type: IDLE, owner: COMPUTER, energy: 5 },
  ],
  paths: [
    [0, 1],
    [1, 2],
    [2, 3],
  ],
}

/** A game in which your shield is ready, and your main node is selected. */
function withShield(): Session {
  const session = createSession({ map: SHIELD_MAP })
  session.press(0)
  session.release()
  for (let level = 1; level < 5; level++) session.upgrade()
  return session
}

/** A drag from your main node over these nodes and empty places, without lifting the finger. */
function draggedOver(way: readonly (number | null)[], session: Session = network()): Session {
  session.press(YOUR_MAIN)
  for (const node of way) session.dragTo(node)
  return session
}

function network(): Session {
  return createSession({ map: NETWORK_MAP })
}

/**
 * A drag from your node 0 over your nodes 1, 2 and 3, during which the computer takes the node 2.
 */
function cutOff(): Session {
  const own = { column: 0, row: 0, main: false, type: IDLE, owner: YOU, energy: 5 }
  const map: GameMap = {
    id: 'test',
    name: 'Test',
    nodes: [
      { ...own, main: true },
      own,
      { ...own, energy: 0.5 },
      own,
      { ...own, main: true, owner: COMPUTER },
    ],
    paths: [
      [0, 1],
      [1, 2],
      [2, 3],
      [4, 2],
    ],
  }
  const session = createSession({ map })
  session.press(0)
  for (const node of [1, 2, 3]) session.dragTo(node)
  const game = session.state.game as Game
  game.setRoute(COMPUTER, 4, [2])
  // The game is slower during the drag, so this is 6 seconds for it.
  session.advance(24)
  return session
}

/** The finger goes down on a node or an empty place, and up again. */
function tap(session: Session, node: number | null): void {
  session.press(node)
  session.release()
}

/** A drag from one of your nodes to another node, or to an empty place. */
function drag(session: Session, from: number, to: number | null): void {
  session.press(from)
  session.dragTo(to)
  session.release()
}

function won(): Session {
  const session = createSession({ map: EASY_MAP })
  drag(session, 0, 1)
  session.advance(8)
  return session
}

/** EASY_MAP with a full third node of yours, which has types to choose from. */
const CHOICE_MAP: GameMap = {
  ...EASY_MAP,
  nodes: [
    ...EASY_MAP.nodes,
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
  const session = createSession({ map: CHOICE_MAP })
  tap(session, 2)
  session.upgrade()
  return session
}

function cannonOf(session: Session): NodeType {
  const cannon = session.state.game.nodes[2]?.type.choices.find(({ kind }) => kind === 'cannon')
  if (!cannon) throw new Error('No cannon to choose')
  return cannon
}

/**
 * A map in which your node 2 can link. It is next to your main node 0, and to the node 1 of the
 * computer.
 */
const LINK_MAP: GameMap = {
  id: 'test',
  name: 'Test',
  nodes: [
    ...EASY_MAP.nodes,
    { column: 1, row: 0, main: false, type: { ...PRODUCING, link: true }, owner: YOU, energy: 5 },
  ],
  paths: [
    [0, 2],
    [1, 2],
  ],
}

/** A session in which the next press links your node 2. */
function linking(): Session {
  const session = createSession({ map: LINK_MAP })
  tap(session, 2)
  session.toggleLink()
  return session
}

/** Holds the node until its ring is closed, without lifting the finger. */
function hold(session: Session, node = YOUR_MAIN): Session {
  session.press(node)
  session.advance(0.5)
  return session
}

/** A session in which these nodes were tapped one after the other. */
function tapped(...nodes: (number | null)[]): Session {
  const session = createSession()
  for (const node of nodes) tap(session, node)
  return session
}

/** A session in which you dragged from your main node to the node, or to an empty place. */
function dragged(to: number | null): Session {
  const session = createSession()
  drag(session, YOUR_MAIN, to)
  return session
}

describe('energy grid session', () => {
  beforeEach(() => localStorage.clear())

  it('selects one of your nodes', () => {
    expect(tapped(YOUR_MAIN).state.selected).toBe(YOUR_MAIN)
  })

  it('sends to a neighbour that is dragged to, and keeps the selection', () => {
    const { state } = dragged(LEFT)

    expect(state.game.nodes[YOUR_MAIN]?.flow).toBe(LEFT)
    expect(state).toMatchObject({ selected: YOUR_MAIN, drag: undefined })
  })

  it.each([
    ['changes the direction with a drag to another neighbour', RIGHT, RIGHT],
    ['keeps sending with a drag to where it already sends', LEFT, LEFT],
    ['stops sending with a drag into empty space', null, null],
    ['keeps sending with a drag to a node that is not connected', FAR, LEFT],
    ['keeps sending with a drag back onto the node', YOUR_MAIN, LEFT],
  ])('%s', (_, to, flow) => {
    const session = dragged(LEFT)
    drag(session, YOUR_MAIN, to)

    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBe(flow)
    expect(session.state.selected).toBe(YOUR_MAIN)
  })

  it.each([
    ['a neighbour', LEFT, [LEFT], 'send'],
    ['an empty place', null, [LEFT], 'store'],
    ['the node itself', YOUR_MAIN, [], 'none'],
    ['a node that is not connected', FAR, [LEFT], 'none'],
  ])('shows what letting go does over %s', (_, node, route, action) => {
    const session = createSession()
    session.press(YOUR_MAIN)
    session.dragTo(LEFT)
    session.dragTo(node)

    expect(session.state.drag).toEqual({ from: YOUR_MAIN, route, action, charge: 0 })
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
  })

  it.each([
    ['another node', [LEFT]],
    ['the selected node', [YOUR_MAIN]],
    ['an empty place', [null]],
    ['a node that is not connected', [FAR]],
  ])('never changes a flow with a tap on %s', (_, nodes) => {
    const session = dragged(RIGHT)
    for (const node of nodes) tap(session, node)

    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBe(RIGHT)
  })

  it('sends from a node that was captured, also back to another of yours', () => {
    const session = dragged(LEFT)
    // Long enough to capture the neighbour.
    session.advance(20)
    tap(session, LEFT)
    expect(session.state.selected).toBe(LEFT)
    expect(session.state.game.nodes[LEFT]?.flow).toBeNull()

    drag(session, LEFT, YOUR_MAIN)
    expect(session.state.game.nodes[LEFT]?.flow).toBe(YOUR_MAIN)
  })

  it('selects another node of yours, and turns linking off', () => {
    const map: GameMap = {
      id: 'test',
      name: 'Test',
      nodes: [YOU, YOU].map((owner) => {
        const type = { ...PRODUCING, link: true }
        return { column: 0, row: 0, main: true, type, owner, energy: 1 }
      }),
      paths: [],
    }
    const session = createSession({ map })
    tap(session, 0)
    session.toggleLink()
    tap(session, 1)

    expect(session.state).toMatchObject({ selected: 1, mode: 'send' })
  })

  it('keeps the selection with a tap on the selected node', () => {
    const session = linking()
    tap(session, 2)

    expect(session.state).toMatchObject({ selected: 2, mode: 'link' })
    expect(session.state.game.balls).toEqual([])
  })

  it.each([
    ['an empty place', null],
    ['a neighbour that is not yours', LEFT],
  ])('ends the selection with a press on %s, and starts no drag', (_, node) => {
    const session = tapped(YOUR_MAIN)
    session.press(node)

    expect(session.state).toMatchObject({ selected: undefined, drag: undefined })
  })

  it.each([
    ['the drag is cancelled', (session: Session) => session.cancelDrag()],
    ['the game is paused', (session: Session) => session.pause()],
    ['a new game starts', (session: Session) => session.restart()],
  ])('ends a drag without an action when %s', (_, end) => {
    const session = createSession()
    session.press(YOUR_MAIN)
    session.dragTo(LEFT)
    end(session)
    expect(session.state.drag).toBeUndefined()

    session.release()
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
  })

  it('ends a drag when the choice of a type opens', () => {
    const session = createSession({ map: CHOICE_MAP })
    session.press(2)
    session.upgrade()

    expect(session.state).toMatchObject({ choosing: 2, drag: undefined })
  })

  it.each([
    ['a node of the computer', THEIR_MAIN],
    ['a neutral node', LEFT],
  ])('cannot use %s', (_, node) => {
    expect(tapped(node).state.selected).toBeUndefined()
  })

  it('shortens a drag when a path on its route closes', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const own = { column: 0, row: 0, main: false, type: IDLE, owner: YOU, energy: 10 }
    const map: GameMap = {
      id: 'test',
      name: 'Test',
      // Your nodes 0 and 1 are next to the switch 2, and only the path to node 0 stays open.
      nodes: [
        { ...own, main: true },
        own,
        { ...own, owner: null, energy: 0 },
        { ...own, main: true, owner: COMPUTER },
      ],
      paths: [
        [0, 1],
        [0, 2],
        [1, 2],
      ],
      switch: { node: 2, sides: [[0, 1]] },
    }
    const session = createSession({ map })
    const game = session.state.game as Game
    game.discharge(YOU, 1, [2])
    session.press(1)
    session.dragTo(2)
    expect(session.state.drag).toMatchObject({ route: [2], action: 'send' })

    session.advance(20)

    expect(game.nodes[2]?.owner).toBe(YOU)
    expect(session.state.drag).toMatchObject({ route: [], action: 'none' })
    vi.restoreAllMocks()
  })

  it('ends the drag and the selection when the node is lost', () => {
    const node = { column: 0, row: 0, type: IDLE }
    const map: GameMap = {
      id: 'test',
      name: 'Test',
      nodes: [
        { ...node, main: true, owner: YOU, energy: 5 },
        { ...node, main: false, owner: YOU, energy: 1 },
        { ...node, main: true, owner: COMPUTER, energy: 5 },
      ],
      paths: [[1, 2]],
    }
    const session = createSession({ map })
    session.press(1)
    // Lets the computer make a move.
    const game = session.state.game as Game
    game.setRoute(COMPUTER, 2, [1])
    // The game is slower during the drag, so this is 6 seconds for it.
    session.advance(24)

    expect(session.state).toMatchObject({ selected: undefined, drag: undefined })
  })

  it('ends a drag when the game ends', () => {
    const full = { column: 1, row: 0, main: false, type: PRODUCING, owner: YOU, energy: 10 }
    const session = createSession({ map: { ...EASY_MAP, nodes: [...EASY_MAP.nodes, full] } })
    drag(session, 0, 1)
    session.press(2)
    session.advance(32)

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.drag).toBeUndefined()
  })

  it('closes the ring in half a second of real time', () => {
    const session = createSession()
    session.press(YOUR_MAIN)
    session.advance(0.25)
    expect(session.state.drag?.charge).toBeCloseTo(0.5)

    session.advance(0.25)
    expect(session.state.drag?.charge).toBe(1)
    session.advance(1)
    expect(session.state.drag?.charge).toBe(1)
  })

  it('closes no ring while the node has too little energy', () => {
    const session = createSession({ map: EMPTYING_MAP })
    drag(session, 0, 1)
    session.advance(5)
    hold(session, 0)

    expect(session.state.drag?.charge).toBe(0)
  })

  it.each([
    ['a neighbour', LEFT],
    ['an empty place', null],
  ])('opens the ring once the finger leaves for %s, also if it comes back', (_, node) => {
    const session = createSession()
    session.press(YOUR_MAIN)
    session.advance(0.25)
    session.dragTo(node)
    expect(session.state.drag?.charge).toBe(0)

    session.dragTo(YOUR_MAIN)
    session.advance(0.5)
    expect(session.state.drag?.charge).toBe(0)
  })

  it('closes the ring again in the next drag', () => {
    const session = createSession()
    drag(session, YOUR_MAIN, null)
    hold(session)

    expect(session.state.drag?.charge).toBe(1)
  })

  it('discharges into a neighbour that is dragged to after a hold, only once', () => {
    const session = hold(createSession())
    session.dragTo(LEFT)
    expect(session.state.drag).toMatchObject({ action: 'discharge', route: [LEFT], charge: 1 })
    session.release()

    expect(session.state.game.balls).toMatchObject([{ to: LEFT }])
    expect(session.state.game.nodes[YOUR_MAIN]).toMatchObject({ energy: 0, flow: null })
    expect(session.state.selected).toBe(YOUR_MAIN)

    drag(session, YOUR_MAIN, LEFT)
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBe(LEFT)
  })

  it('discharges nothing once the node has sent its energy, and keeps where it sends to', () => {
    const session = createSession({ map: EMPTYING_MAP })
    drag(session, 0, 1)
    hold(session, 0)
    session.dragTo(1)
    expect(session.state.drag?.action).toBe('discharge')

    session.advance(20)
    expect(session.state.drag?.action).toBe('none')
    const balls = session.state.game.balls.length
    session.release()

    expect(session.state.game.balls).toHaveLength(balls)
    expect(session.state.game.nodes[0]?.flow).toBe(1)
  })

  it.each([
    ['into empty space', null],
    ['back onto the node', YOUR_MAIN],
    ['to a node that is not connected', FAR],
  ])('discharges nothing with a drag %s after a hold', (_, node) => {
    const session = hold(dragged(LEFT))
    const balls = session.state.game.balls.length
    session.dragTo(LEFT)
    session.dragTo(node)
    expect(session.state.drag).toMatchObject({ action: 'none', charge: 1 })
    session.release()

    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBe(LEFT)
    expect(session.state.game.balls).toHaveLength(balls)
  })

  it('turns linking off once a hold of the selected node closes its ring', () => {
    const session = hold(linking(), 2)

    expect(session.state).toMatchObject({ mode: 'send', drag: { charge: 1 } })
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

  it('links to a node that is pressed next, and ends the link the same way', () => {
    const session = linking()
    session.press(0)

    expect(session.state.game.nodes[2]).toMatchObject({ linkedTo: 0, flow: null })
    expect(session.state).toMatchObject({ mode: 'send', selected: 2, drag: undefined })

    session.toggleLink()
    tap(session, 0)

    expect(session.state.game.nodes[2]?.linkedTo).toBeNull()
  })

  it('does not link with a press on a node that cannot be linked', () => {
    const session = linking()
    tap(session, 1)

    expect(session.state.game.nodes[2]).toMatchObject({ linkedTo: null, flow: null })
    expect(session.state).toMatchObject({ mode: 'send', selected: undefined })
  })

  it('sends with a drag while linking is on, which turns it off', () => {
    const session = linking()
    drag(session, 2, 0)

    expect(session.state.game.nodes[2]).toMatchObject({ linkedTo: null, flow: 0 })
    expect(session.state.mode).toBe('send')
  })

  it('upgrades the selected full node, and keeps it selected', () => {
    const session = createSession()
    // Long enough to fill your main node.
    session.advance(16)
    tap(session, YOUR_MAIN)
    session.upgrade()

    expect(session.state.game.nodes[YOUR_MAIN]).toMatchObject({ level: 2, energy: 15 })
    expect(session.state.selected).toBe(YOUR_MAIN)
  })

  it('does not upgrade a node with too little energy, and keeps it selected', () => {
    const session = tapped(YOUR_MAIN)
    session.upgrade()

    expect(session.state.game.nodes[YOUR_MAIN]?.level).toBe(1)
    expect(session.state.selected).toBe(YOUR_MAIN)
  })

  it('does not upgrade while paused', () => {
    const session = createSession()
    session.advance(16)
    tap(session, YOUR_MAIN)
    session.pause()
    session.upgrade()

    expect(session.state.game.nodes[YOUR_MAIN]?.level).toBe(1)
  })

  it('does not upgrade after the end', () => {
    const full = { column: 1, row: 0, main: false, type: PRODUCING, owner: YOU, energy: 10 }
    const session = createSession({ map: { ...EASY_MAP, nodes: [...EASY_MAP.nodes, full] } })
    drag(session, 0, 1)
    session.advance(8)
    tap(session, 2)
    session.upgrade()

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.game.nodes[2]?.level).toBe(1)
  })

  it('opens the choice of a type instead of upgrading, and keeps the selection', () => {
    const { state } = choosing()

    expect(state.choosing).toBe(2)
    expect(state.selected).toBe(2)
    expect(state.game.nodes[2]?.level).toBe(1)
  })

  it('lets no time pass and ignores presses while a type is chosen', () => {
    const session = choosing()
    session.advance(10)
    tap(session, 0)

    expect(session.state.time).toBe(0)
    expect(session.state.selected).toBe(2)
  })

  it('upgrades to the chosen type, and goes on', () => {
    const session = choosing()
    session.choose(cannonOf(session))
    session.advance(1)

    expect(session.state).toMatchObject({ choosing: undefined, selected: 2 })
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

    expect(session.state).toMatchObject({ choosing: undefined, selected: 2 })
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
    session.restart()

    expect(session.state.choosing).toBeUndefined()
  })

  it('opens no choice after the end', () => {
    const session = createSession({ map: CHOICE_MAP })
    drag(session, 0, 1)
    session.advance(8)
    tap(session, 2)
    session.upgrade()

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.choosing).toBeUndefined()
  })

  it('starts over with a new game', () => {
    const session = dragged(LEFT)
    session.advance(3)
    session.restart()

    expect(session.state.selected).toBeUndefined()
    expect(session.state.game.nodes[YOUR_MAIN]?.flow).toBeNull()
    expect(session.state.game.balls).toEqual([])
  })

  it('runs at a quarter of its speed while the finger is down on your node', () => {
    const held = createSession()
    const free = createSession()
    held.press(YOUR_MAIN)
    held.advance(12)
    free.advance(3)

    expect(held.state.time).toBeCloseTo(3)
    expect(held.state.game.nodes).toEqual(free.state.game.nodes)
  })

  it.each([
    ['the finger is lifted', (session: Session) => session.release()],
    ['the drag is cancelled', (session: Session) => session.cancelDrag()],
  ])('runs at full speed again once %s', (_, end) => {
    const session = createSession()
    session.press(YOUR_MAIN)
    end(session)
    session.advance(4)

    expect(session.state.time).toBeCloseTo(4)
  })

  it.each<[Difficulty | undefined, number]>([
    ['easy', 4],
    [undefined, 2],
    ['extreme', 1],
  ])('lets the computer move on %s every %i seconds', (difficulty, seconds) => {
    const session = createSession({ difficulty })
    const game = session.state.game as Game

    // The computer stops its node, as it saves energy for an upgrade.
    for (let move = 0; move < 2; move++) {
      game.setRoute(COMPUTER, THEIR_MAIN, [1])
      session.advance(seconds - 0.1)
      expect(game.nodes[THEIR_MAIN]?.flow).toBe(1)

      session.advance(0.1)
      expect(game.nodes[THEIR_MAIN]?.flow).toBeNull()
    }
  })

  it('starts on another difficulty, and keeps it for the next game', () => {
    const session = createSession()
    session.start(DIAMOND, 'extreme')
    session.restart()
    const game = session.state.game as Game
    game.setRoute(COMPUTER, THEIR_MAIN, [1])

    session.advance(1)

    // The computer has stopped its node, which takes 2 seconds on normal.
    expect(game.nodes[THEIR_MAIN]?.flow).toBeNull()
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
    const map: GameMap = {
      id: 'test',
      name: 'Test',
      nodes: [
        { ...node, owner: YOU },
        { ...node, owner: COMPUTER },
      ],
      paths: [[0, 1]],
    }
    const short = createSession({ map })
    const long = createSession({ map })
    for (const session of [short, long]) {
      drag(session, 0, 1)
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
    tap(session, YOUR_MAIN)

    expect(session.state.selected).toBeUndefined()
    expect(session.state.time).toBe(0)
    expect(session.state.game.nodes).toEqual(nodes)

    session.resume()
    session.advance(3)
    expect(session.state.time).toBeCloseTo(3)
  })

  it.each<[Speed, number]>([
    ['slow', 7],
    ['normal', 10],
    ['fast', 12],
  ])('plays the same game on %s, but %i seconds of it in 10', (speed, seconds) => {
    const normal = createSession()
    normal.advance(seconds)
    saveSpeed(speed)
    const session = createSession()
    for (let frame = 0; frame < 100; frame++) session.advance(0.1)

    expect(session.state.time).toBeCloseTo(seconds)
    expect(session.state.game.nodes.map(({ flow }) => flow)).toEqual(
      normal.state.game.nodes.map(({ flow }) => flow),
    )
  })

  it.each<Speed>(['slow', 'fast'])('runs at a quarter of %s during a drag', (speed) => {
    saveSpeed(speed)
    const session = createSession()
    session.press(YOUR_MAIN)
    session.advance(0.25)

    expect(session.state.time).toBeCloseTo((0.25 * SPEEDS[speed]) / 4)
    // The ring still closes in real time.
    expect(session.state.drag?.charge).toBeCloseTo(0.5)
  })

  it('goes through the speeds, and keeps the last one for new games', () => {
    const session = createSession()
    expect(session.state.speed).toBe('normal')

    session.play()
    expect(session.state.speed).toBe('fast')
    session.restart()
    expect(session.state.speed).toBe('fast')
    session.play()
    expect(session.state.speed).toBe('slow')
    // E.g. after the app was closed.
    expect(createSession().state.speed).toBe('slow')
    session.play()
    expect(session.state.speed).toBe('normal')
  })

  it('goes on at the same speed after a pause', () => {
    const session = createSession()
    session.play()
    session.pause()
    session.play()

    expect(session.state).toMatchObject({ paused: false, speed: 'fast' })
  })

  it('keeps the speed after the end', () => {
    const session = won()
    session.play()

    expect(session.state.speed).toBe('normal')
  })

  it('shows that you won, and stops the time', () => {
    const session = won()
    const { time } = session.state
    session.advance(5)

    expect(session.state.game.winner).toBe(YOU)
    expect(session.state.resultOpen).toBe(true)
    expect(session.state.time).toBe(time)
  })

  it('saves the first win as the best time', () => {
    const { time, newBest, previousBest } = won().state

    expect({ newBest, previousBest }).toEqual({ newBest: true, previousBest: undefined })
    expect(loadBestTime('test', 'normal')).toBe(Math.floor(time))
  })

  it.each([
    ['keeps a better time', 1, false],
    ['replaces a worse time', 100, true],
  ])('%s', (_, previousBest, newBest) => {
    saveBestTime('test', 'normal', previousBest)

    const session = won()
    expect(session.state).toMatchObject({ newBest, previousBest })

    session.restart()
    expect(session.state).toMatchObject({ newBest: false, previousBest: undefined })
  })

  it('saves no time when you lose', () => {
    saveBestTime('diamond', 'normal', 100)
    const session = createSession()
    session.advance(70)

    expect(session.state).toMatchObject({ newBest: false, previousBest: 100 })
    expect(loadBestTime('diamond', 'normal')).toBe(100)
  })

  it('lets both computers play on 3 way', () => {
    const session = createSession()
    const map = MAPS.find(({ id }) => id === 'three-way') as GameMap
    session.start(map, 'normal')
    session.advance(30)

    const owners = session.state.game.nodes.map(({ owner }) => owner)
    for (const computer of COMPUTERS) {
      expect(owners.filter((owner) => owner === computer).length).toBeGreaterThan(1)
    }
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
    session.restart()

    expect(session.state).toMatchObject({ time: 0, paused: false, resultOpen: false })
    expect(session.state.game.winner).toBeNull()
    // The computer waits 2 seconds again.
    session.advance(1.9)
    expect(session.state.game.nodes[THEIR_MAIN]?.flow).toBeNull()
  })

  it.each([
    ['goes on over your nodes', [6, 3, 1], [6, 3, 1], 'send'],
    ['shortens the route with a drag back onto it', [6, 3, 1, 6], [6], 'send'],
    ['branches off in the middle of the route', [6, 3, 4], [6, 4], 'send'],
    ['empties the route with a drag back to the start', [6, 3, YOUR_MAIN], [], 'none'],
    ['goes on behind a neutral node', [6, 4, 2, 5], [6, 4, 2, 5], 'send'],
    ['goes on behind a node of the computer', [6, 3, 1, 0, 2], [6, 3, 1, 0, 2], 'send'],
    ['keeps the route over a node that it cannot reach', [6, 5], [6], 'none'],
    ['goes on after a node that it cannot reach', [6, 5, 3], [6, 3], 'send'],
    ['goes on after empty space', [6, null, 3], [6, 3], 'send'],
  ])('%s', (_, way, route, action) => {
    expect(draggedOver(way).state.drag).toMatchObject({ route, action })
  })

  it('sends along the route that the drag has reached', () => {
    const session = draggedOver([6, 3, 1])
    session.release()

    expect(session.state.game.nodes[YOUR_MAIN]?.route).toEqual([6, 3, 1])
  })

  it('stores with a drag into empty space, also after a route', () => {
    const session = draggedOver([6, 3])
    session.release()
    draggedOver([6, 3, null], session)
    expect(session.state.drag).toMatchObject({ route: [6, 3], action: 'store' })
    session.release()

    expect(session.state.game.nodes[YOUR_MAIN]?.route).toEqual([])
  })

  it('discharges along a route', () => {
    const session = hold(network())
    for (const node of [6, null, 3]) session.dragTo(node)
    expect(session.state.drag).toMatchObject({ action: 'discharge', route: [6, 3] })
    session.release()
    // The ball is on its second path.
    session.advance(6)

    expect(session.state.game.balls).toContainEqual(expect.objectContaining({ from: 6, to: 3 }))
    expect(session.state.game.nodes[YOUR_MAIN]?.route).toEqual([])
  })

  it('discharges nothing into empty space after a route', () => {
    const session = hold(network())
    for (const node of [6, 3, null]) session.dragTo(node)
    expect(session.state.drag).toMatchObject({ route: [6, 3], action: 'none' })
    session.release()

    expect(session.state.game.balls).toEqual([])
  })

  it('keeps the route over a node that is lost during the drag', () => {
    const session = cutOff()

    expect(session.state.game.nodes[2]?.owner).toBeNull()
    expect(session.state.drag).toMatchObject({ route: [1, 2, 3], action: 'send' })
  })

  it('casts your shield on the node that is pressed next', () => {
    const session = withShield()
    session.toggleShield()
    expect(session.state).toMatchObject({ mode: 'shield', selected: undefined })

    session.press(2)
    expect(session.state).toMatchObject({ mode: 'send', selected: undefined, drag: undefined })
    expect(yourShield(session.state)?.node).toBe(2)
    // It has to charge first.
    session.toggleShield()
    expect(session.state.mode).toBe('send')
  })

  it.each([
    ['another press of the button', (session: Session) => session.toggleShield()],
    ['a press of an empty place', (session: Session) => session.press(null)],
    ['a press of a node that cannot get it', (session: Session) => session.press(3)],
    ['a pause', (session: Session) => session.pause()],
  ])('ends casting your shield with %s', (_, end) => {
    const session = withShield()
    session.toggleShield()
    end(session)

    expect(session.state.mode).toBe('send')
    expect(yourShield(session.state)?.isReady).toBe(true)
  })

  it('does not cast your shield before level 5, or during a pause', () => {
    const early = createSession({ map: SHIELD_MAP })
    early.toggleShield()
    expect(early.state.mode).toBe('send')

    const session = withShield()
    session.pause()
    session.toggleShield()
    expect(session.state.mode).toBe('send')
  })

  it('reports every change', () => {
    const onChange = vi.fn()
    const session = createSession({ onChange })
    session.restart()
    session.press(YOUR_MAIN)
    session.dragTo(LEFT)
    session.release()
    session.advance(1)

    expect(onChange).toHaveBeenCalledTimes(5)
  })
})

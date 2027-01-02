import { beforeEach, describe, expect, it } from 'vitest'
import { BALL_SPEED } from './ball'
import { Game } from './game'
import { COMPUTER, MAPS, type MapNode, type NodeType, type Path, type Player, YOU } from './map'

/** The switch of the board below. */
const SWITCH = 3
const PATHS: readonly Path[] = [
  [0, 1],
  [0, 2],
  [1, SWITCH],
  [2, SWITCH],
  [SWITCH, 4],
  [SWITCH, 5],
]

const TYPE: NodeType = {
  capacity: 10,
  production: 0,
  sending: 2,
  kept: 0.5,
  maxLevel: 5,
  boost: 0.2,
  armor: 0,
  upgradeCost: 1,
  kind: 'basic',
  ballSpeed: 1,
  dischargeSpeed: 1,
  shield: false,
  shieldBonus: 0,
  link: false,
  linkBoost: 1,
  choices: [],
}

function node(owner: Player | null, changes: Partial<MapNode> = {}): MapNode {
  const start = { column: 0, row: 0, main: false, type: TYPE }
  return { ...start, owner, energy: owner === null ? 0 : 10, ...changes }
}

/** What the next random numbers are. 0 keeps the first path of a side open, and 0.9 the last. */
let randoms: number[] = []

function nextRandom(): number {
  const next = randoms.shift()
  if (next === undefined) throw new Error('No random number is left')
  return next
}

/**
 * Your nodes 0 to 2 are on one side of the switch, and the nodes 4 and 5 of the computer on the
 * other one. Nothing produces.
 */
function game(second = node(YOU)): Game {
  const nodes = [
    node(YOU, { main: true }),
    node(YOU),
    second,
    node(null),
    node(COMPUTER),
    node(COMPUTER),
    node(COMPUTER, { main: true }),
  ]
  const sides = [
    [1, 2],
    [4, 5],
  ]
  return new Game({ nodes, paths: PATHS, switch: { node: SWITCH, sides } }, nextRandom)
}

/** The neighbors that the switch has an open path to. */
function open(board: Game): number[] {
  return [1, 2, 4, 5].filter((index) => board.hasPath(index, SWITCH))
}

/** Your node 1 captures the switch with a discharge. */
function capture(board: Game): void {
  board.discharge(YOU, 1, [SWITCH])
  board.advance(5)
  expect(board.nodes[SWITCH]?.owner).toBe(YOU)
}

describe('a switch', () => {
  beforeEach(() => {
    randoms = [0, 0.9]
  })

  it('has all paths open while it is neutral', () => {
    expect(open(game())).toEqual([1, 2, 4, 5])
  })

  it.each([
    [
      [0, 0],
      [1, 4],
    ],
    [
      [0, 0.9],
      [1, 5],
    ],
    [
      [0.9, 0],
      [2, 4],
    ],
  ])('keeps one random path on each side when it is captured', (numbers, expected) => {
    randoms = numbers
    const board = game()
    capture(board)

    expect(open(board)).toEqual(expected)
    expect(board.hasPath(0, 1)).toBe(true)
    // The same in the other direction.
    expect([1, 2, 4, 5].filter((index) => board.hasPath(SWITCH, index))).toEqual(expected)
  })

  it('opens all paths when it is neutral again, and picks new ones for the next owner', () => {
    const board = game()
    capture(board)
    expect(open(board)).toEqual([1, 5])

    // Uses up exactly the energy that the switch kept.
    board.setRoute(COMPUTER, 5, [SWITCH])
    while (board.nodes[SWITCH]?.owner === YOU) board.advance(0.5)
    expect(open(board)).toEqual([1, 2, 4, 5])

    randoms = [0.9, 0]
    board.discharge(COMPUTER, 4, [SWITCH])
    board.advance(5)
    expect(board.nodes[SWITCH]?.owner).toBe(COMPUTER)
    expect(open(board)).toEqual([2, 4])
  })

  it('stops nodes that send into a path that closes, but their balls still arrive', () => {
    const board = game()
    board.discharge(YOU, 1, [SWITCH])
    board.advance(1 / BALL_SPEED - 0.6)
    board.setRoute(YOU, 2, [SWITCH])
    while (board.nodes[SWITCH]?.owner === null) board.advance(0.1)

    expect(board.nodes[2]?.flow).toBeNull()
    const coming = board.balls.length
    expect(coming).toBeGreaterThan(0)

    board.advance(5)
    expect(board.nodes[SWITCH]?.energy).toBeCloseTo(5 + coming)
  })

  it('ends routes over it where a path closes', () => {
    const board = game()
    board.setRoute(YOU, 0, [1, SWITCH])
    board.setRoute(YOU, 2, [0, 1, SWITCH])
    randoms = [0.9, 0.9]
    capture(board)

    expect(board.nodes[0]?.route).toEqual([1])
    expect(board.nodes[2]?.route).toEqual([0, 1])
  })

  it('keeps a ball whose route goes on over a path that has closed', () => {
    const fast = { ...TYPE, capacity: 20, dischargeSpeed: 3 }
    const board = game(node(YOU, { type: fast, energy: 20 }))
    capture(board)
    board.discharge(YOU, 0, [1, SWITCH, 5])
    // Before the ball gets there, the switch is lost, and taken back with other paths.
    board.discharge(COMPUTER, 5, [SWITCH])
    board.advance(1 / BALL_SPEED)
    expect(board.nodes[SWITCH]?.owner).toBeNull()
    randoms = [0.9, 0]
    board.discharge(YOU, 2, [SWITCH])
    board.advance(0.5 / BALL_SPEED)
    expect(open(board)).toEqual([2, 4])

    const before = board.nodes[SWITCH]?.energy ?? 0
    board.advance(5)
    expect(board.nodes[SWITCH]?.energy).toBeGreaterThan(before)
    expect(board.nodes[5]?.owner).toBe(COMPUTER)
  })
})

it('has all its paths on one of its sides, on each map', () => {
  for (const map of MAPS) {
    if (!map.switch) continue
    const { node, sides } = map.switch
    const neighbors = map.paths.flatMap(([a, b]) => (a === node ? [b] : b === node ? [a] : []))
    expect(sides.flat().toSorted()).toEqual(neighbors.toSorted())
  }
})

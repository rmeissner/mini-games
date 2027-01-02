import { describe, expect, it } from 'vitest'
import { Game } from './game'
import { type Grid, type MapNode, type NodeType, WAVES, YOU } from './map'

const TYPE: NodeType = {
  capacity: 10,
  production: 0,
  sending: 2,
  kept: 0.5,
  maxLevel: Infinity,
  boost: 0,
  armor: 0,
  upgradeCost: 0,
  kind: 'basic',
  ballSpeed: 1,
  dischargeSpeed: 1,
  shield: false,
  shieldBonus: 0,
  link: false,
  linkBoost: 1,
  choices: [],
}

// Waves come in at the border, and go on over the inner node to the main node.
const BORDER = 0
const INNER = 1
const MAIN = 2

const NEUTRAL: MapNode = { column: 0, row: 0, main: false, type: TYPE, owner: null, energy: 0 }

function grid(border: Partial<MapNode> = {}, inner: Partial<MapNode> = {}): Grid {
  return {
    nodes: [
      { ...NEUTRAL, ...border },
      { ...NEUTRAL, ...inner },
      { ...NEUTRAL, main: true, owner: YOU, energy: 10 },
    ],
    paths: [
      [BORDER, INNER],
      [INNER, MAIN],
    ],
    spawns: [{ column: 0, row: -1, node: BORDER }],
  }
}

/** The seconds that an ordinary ball needs for a path, and a bit more. */
const PATH = 5.1

describe('waves on the board', () => {
  it('fly on over empty nodes, which stay neutral, until they are stopped', () => {
    const game = new Game(grid())
    game.spawn(0, 4)
    game.advance(PATH)

    expect(game.nodes[BORDER]).toMatchObject({ owner: null, energy: 0, charger: null })
    expect(game.balls[0]).toMatchObject({ player: WAVES, from: BORDER, to: INNER, energy: 4 })
    expect(game.collected).toBe(0)

    game.advance(2 * PATH)

    expect(game.balls).toEqual([])
    expect(game.nodes[MAIN]?.energy).toBe(6)
    expect(game.collected).toBe(4)
    expect(game.winner).toBeNull()
  })

  it('make a node neutral that they overwhelm, and fly on with the rest at the same speed', () => {
    const game = new Game(grid({ owner: YOU, energy: 3 }))
    game.upgrade(YOU, BORDER)
    game.spawn(0, 5, 1)
    game.advance(1.1)

    expect(game.nodes[BORDER]).toMatchObject({ owner: null, level: 1, energy: 0 })
    expect(game.balls[0]).toMatchObject({ to: INNER, energy: 2, speed: 1 })
    expect(game.collected).toBe(3)
  })

  it('are used up by the energy of a node that holds', () => {
    const game = new Game(grid({ owner: YOU, energy: 5 }))
    game.spawn(0, 5)
    game.advance(PATH)

    expect(game.nodes[BORDER]).toMatchObject({ owner: YOU, energy: 0 })
    expect(game.balls).toEqual([])
    expect(game.collected).toBe(5)
  })

  it('leave the energy of a neutral node alone', () => {
    const game = new Game(grid({ energy: 3 }))
    game.spawn(0, 2)
    game.advance(PATH)

    expect(game.nodes[BORDER]).toMatchObject({ owner: null, energy: 3 })
    expect(game.balls.map(({ energy }) => energy)).toEqual([2])
    expect(game.collected).toBe(0)
  })

  it('use up your energy in a node that is still neutral', () => {
    const game = new Game(grid({}, { owner: YOU, energy: 3 }))
    game.discharge(YOU, INNER, [BORDER])
    game.advance(PATH)
    expect(game.nodes[BORDER]).toMatchObject({ owner: null, charger: YOU, energy: 3 })
    game.spawn(0, 4)
    game.advance(PATH)

    expect(game.nodes[BORDER]).toMatchObject({ owner: null, charger: null, energy: 0 })
    expect(game.balls.map(({ energy }) => energy)).toEqual([1])
  })

  it('cancel out your balls on a path', () => {
    const game = new Game(grid({}, { owner: YOU, energy: 10 }))
    game.spawn(0, 5)
    game.advance(PATH)
    game.setRoute(YOU, INNER, [BORDER])
    game.advance(0.1)
    game.setRoute(YOU, INNER, [])
    game.advance(3)

    expect(game.balls.map(({ player, energy }) => [player, energy])).toEqual([[WAVES, 4]])
    expect(game.collected).toBe(1)
  })

  it('are blocked by a shield node up to its level, which takes their energy', () => {
    const game = new Game(grid({ owner: YOU, energy: 5, type: { ...TYPE, shield: true } }))
    game.spawn(0, 1)
    game.advance(PATH)

    expect(game.nodes[BORDER]?.energy).toBe(6)
    expect(game.collected).toBe(1)
  })

  it('are stopped by your shield', () => {
    const game = new Game(grid({ owner: YOU, energy: 1 }))
    for (let level = 1; level < 5; level++) game.upgrade(YOU, MAIN)
    game.spawn(0, 50)
    game.advance(4)
    game.castShield(YOU, BORDER)
    game.advance(2)

    expect(game.nodes[BORDER]).toMatchObject({ owner: YOU, energy: 1 })
    expect(game.collected).toBe(50)
  })

  it('win once they overwhelm your main node, and what came through is not collected', () => {
    const game = new Game(grid())
    game.spawn(0, 15)
    game.spawn(0, 2)
    game.advance(3 * PATH)

    expect(game.winner).toBe(WAVES)
    expect(game.collected).toBe(10)

    game.spawn(0, 1)
    expect(game.balls).toEqual([])
  })

  it('come in at no place that you could send to', () => {
    const game = new Game(grid({ owner: YOU, energy: 10 }))
    game.setRoute(YOU, BORDER, [3])

    expect(game.hasPath(BORDER, 3)).toBe(false)
    expect(game.nodes[BORDER]?.route).toEqual([])
  })
})

describe('armor without a level cap', () => {
  it('grows by a factor up to level 5, and then evenly', () => {
    const armored = { ...TYPE, armor: 0.2 }
    const game = new Game(grid({ owner: YOU, energy: 5, type: armored }))
    const heldOff: number[] = []
    for (let level = 1; level <= 8; level++) {
      heldOff.push(1 / (game.nodes[BORDER]?.damage ?? 0))
      game.upgrade(YOU, BORDER)
    }
    const added = heldOff.slice(1).map((value, index) => value - (heldOff[index] ?? 0))

    expect(heldOff[4]).toBeCloseTo(1 / 0.8 ** 4)
    expect(added[3]).toBeGreaterThan(added[2] ?? 0)
    for (const step of added.slice(4)) expect(step).toBeCloseTo(added[3] ?? 0)
  })
})

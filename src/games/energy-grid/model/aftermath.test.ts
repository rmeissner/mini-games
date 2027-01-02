import { describe, expect, it } from 'vitest'
import { AFTERMATH } from './aftermath'
import { type EnergyKind, ORDINARY, SPECIAL } from './energy-kind'
import { Game } from './game'
import { type MapNode, type NodeType, type Player, WAVES, YOU } from './map'

// Upgrades are free, so that nodes get to a level at once.
const TYPE: NodeType = {
  capacity: 100,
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

// Waves come in at the border, and go on to the main node.
const BORDER = 0
const MAIN = 1

/** The seconds that an ordinary ball needs for a path, and a bit more. */
const PATH = 5.1

interface Start {
  readonly type?: Partial<NodeType>
  readonly owner?: Player | null
  readonly level?: number
}

/** A game with 50 energy in the node at the border, and a main node with 100 next to it. */
function start({ type = {}, owner = YOU, level = 1 }: Start = {}): Game {
  const node: MapNode = { column: 0, row: 0, main: false, type: TYPE, owner, energy: 50 }
  const game = new Game({
    nodes: [
      { ...node, type: { ...TYPE, ...type } },
      { ...node, column: 1, main: true, owner: YOU, energy: 100 },
    ],
    paths: [[BORDER, MAIN]],
    spawns: [{ column: -1, row: 0, node: BORDER }],
  })
  for (let at = 1; at < level; at++) game.upgrade(YOU, BORDER)
  return game
}

/** Lets a ball of this kind come in, and waits until it has reached the border. */
function hit(game: Game, kind: EnergyKind, energy = 10): void {
  game.spawn(0, energy, undefined, kind)
  game.advance(PATH)
}

/** Lets a ball of this kind meet your ball of 100 energy, in the middle of a path. */
function meetBall(kind: EnergyKind, energy: number): Game {
  const game = start({ owner: null })
  hit(game, kind, energy)
  game.discharge(YOU, MAIN, [BORDER])
  game.advance(2.5)
  return game
}

describe('collected energy', () => {
  it('is never below zero while waves are on the board', () => {
    const game = start()
    // Adding these and taking them away again gives a bit less than 0.
    for (const energy of [0.1, 0.1, 1.1]) game.spawn(0, energy)
    expect(game.collected).toBeGreaterThanOrEqual(0)
    expect(game.collected).toBeCloseTo(0)
  })

  it('counts special energy several times, and only the part that was destroyed', () => {
    const game = start({ type: { capacity: 50 } })
    hit(game, SPECIAL.armorPiercing, 60)
    expect(game.collected).toBeCloseTo(50 * SPECIAL.armorPiercing.worth)

    hit(game, ORDINARY, 10)
    expect(game.collected).toBeCloseTo(60 * SPECIAL.armorPiercing.worth)
  })

  it('counts it at a shield node and at your shield as well', () => {
    const taken = start({ type: { shield: true } })
    hit(taken, SPECIAL.rust, 1)
    expect(taken.collected).toBeCloseTo(SPECIAL.rust.worth)
  })
})

describe('poison', () => {
  it('lets a ball that used it up lose energy evenly', () => {
    const game = meetBall(SPECIAL.poison, 20)
    const [ball] = game.balls
    expect(game.balls).toHaveLength(1)
    const { energy = 0, poison = 0 } = ball ?? {}
    expect(poison).toBeCloseTo(80 * AFTERMATH.ballPoison)

    game.advance(1)
    expect(game.balls[0]?.energy).toBeCloseTo(energy - poison)
  })

  it('does not infect a ball that loses', () => {
    const game = meetBall(SPECIAL.poison, 120)
    expect(game.balls).toHaveLength(1)
    expect(game.balls[0]).toMatchObject({ player: WAVES, energy: 20, poison: 0 })
  })

  it('takes a share of the capacity of a node for a few seconds', () => {
    const game = start()
    hit(game, SPECIAL.poison)
    game.advance(AFTERMATH.poisonLasts)
    const left = 40 - 100 * AFTERMATH.nodePoison * AFTERMATH.poisonLasts
    expect(game.nodes[BORDER]?.energy).toBeCloseTo(left)

    game.advance(5)
    expect(game.nodes[BORDER]?.energy).toBeCloseTo(left)
  })

  it('takes no node away', () => {
    const game = start()
    hit(game, SPECIAL.poison, 49)
    game.advance(5)
    expect(game.nodes[BORDER]).toMatchObject({ owner: YOU, energy: 0 })
  })
})

describe('rust', () => {
  it('takes a level of the node, and the energy that does not fit anymore', () => {
    const game = start({ level: 4, type: { capacity: 15 } })
    hit(game, SPECIAL.rust, 1)
    expect(game.nodes[BORDER]).toMatchObject({ level: 3, energy: 45 })
  })

  it('does not take the last two levels, which decide on the type', () => {
    for (const level of [1, 2]) {
      const game = start({ level })
      hit(game, SPECIAL.rust)
      expect(game.nodes[BORDER]).toMatchObject({ level, energy: 40 })
    }
  })
})

describe('jam', () => {
  it('stops a node for a few seconds, which then goes on by itself', () => {
    const game = start({ type: { production: 1 } })
    game.setRoute(YOU, BORDER, [MAIN])
    hit(game, SPECIAL.jammer)
    const node = game.nodes[BORDER]
    const energy = node?.energy ?? 0
    expect(node?.isJammed).toBe(true)
    expect(node?.canDischarge).toBe(false)
    game.discharge(YOU, BORDER, [MAIN])
    game.advance(AFTERMATH.jamLasts - 0.2)
    expect(node?.energy).toBeCloseTo(energy)
    expect(node?.route).toEqual([MAIN])

    game.advance(0.6)
    expect(node?.isJammed).toBe(false)
    expect(node?.energy).not.toBeCloseTo(energy)
  })

  it('makes its link useless meanwhile', () => {
    const game = start({ type: { link: true }, level: 2 })
    game.setLink(YOU, BORDER, MAIN)
    game.advance(0.1)
    expect(game.nodes[MAIN]?.capacity).toBe(200)

    hit(game, SPECIAL.jammer)
    expect(game.nodes[MAIN]?.capacity).toBe(100)
    expect(game.nodes[BORDER]?.linkedTo).toBe(MAIN)

    game.advance(AFTERMATH.jamLasts)
    expect(game.nodes[MAIN]?.capacity).toBe(200)
  })
})

describe('a spark', () => {
  it('takes a part of the energy of the node that used it up, but nothing from the next one', () => {
    const game = start()
    hit(game, SPECIAL.spark)
    expect(game.nodes.map(({ energy }) => energy)).toEqual([30, 100])
  })

  it('removes your balls nearby, and hits your nodes at both ends of a path', () => {
    const game = start({ owner: null })
    hit(game, SPECIAL.spark, 1)
    // An ordinary ball, which uses it up in the middle, and one that is close behind.
    game.setRoute(YOU, MAIN, [BORDER])
    game.advance(0.6)
    game.setRoute(YOU, MAIN, [])
    expect(game.balls).toHaveLength(3)
    game.advance(2)

    expect(game.balls).toEqual([])
    // The node at the other end is neutral.
    expect(game.nodes.map(({ energy }) => energy)).toEqual([50, 73.5])
  })

  it('leaves the other energy of the wave alone', () => {
    const game = start()
    game.spawn(0, 20, undefined, SPECIAL.spark)
    game.advance(1)
    game.spawn(0, 30)
    game.advance(PATH - 1)
    expect(game.balls.map(({ player, energy }) => [player, energy])).toEqual([[WAVES, 30]])
  })

  it('explodes at your shield, but does not hit the node below it', () => {
    const game = start()
    for (let level = 1; level < 5; level++) game.upgrade(YOU, MAIN)
    game.spawn(0, 20, undefined, SPECIAL.spark)
    game.advance(PATH - 1)
    game.castShield(YOU, BORDER)
    game.setRoute(YOU, BORDER, [MAIN])
    game.advance(0.8)
    expect(game.balls.length).toBeGreaterThan(0)
    const energy = game.nodes[BORDER]?.energy ?? 0
    game.setRoute(YOU, BORDER, [])
    game.advance(0.2)

    expect(game.balls).toEqual([])
    expect(game.nodes[BORDER]?.energy).toBe(energy)
  })
})

describe('the events of a game', () => {
  it('tell where a spark exploded', () => {
    const game = start()
    game.spawn(0, 10, undefined, SPECIAL.spark)
    const events = game.advance(PATH)
    expect(events).toMatchObject([{ what: 'blast', from: 2, to: BORDER }])
    expect(events[0]?.progress).toBeCloseTo(1)
  })

  it('tell where energy came back', () => {
    const game = start({ owner: null })
    hit(game, SPECIAL.respawn)
    expect(game.advance(PATH)).toEqual([{ what: 'return', from: BORDER, to: MAIN, progress: 0 }])
  })
})

describe('respawning energy', () => {
  it('comes back once as ordinary energy with its full charge, at a random neutral node', () => {
    const game = start({ owner: null })
    hit(game, SPECIAL.respawn, 20)
    game.advance(PATH)
    // Your main node used it up.
    expect(game.nodes[MAIN]?.energy).toBe(80)
    expect(game.balls).toHaveLength(1)
    expect(game.balls[0]).toMatchObject({ from: BORDER, to: MAIN, energy: 20, kind: ORDINARY })
    expect(game.collected).toBeCloseTo(20 * SPECIAL.respawn.worth)

    game.advance(PATH)
    expect(game.nodes[MAIN]?.energy).toBe(60)
    expect(game.balls).toEqual([])
    expect(game.collected).toBeCloseTo(20 * SPECIAL.respawn.worth + 20)
  })

  it('is gone if there is no neutral node', () => {
    const game = start()
    hit(game, SPECIAL.respawn, 20)
    expect(game.balls).toEqual([])
  })
})

describe('a node', () => {
  const { spark, poison, rust, jammer } = SPECIAL

  it.each([poison, rust, jammer])('is protected by your shield from $aftermath', (kind) => {
    const game = start({ level: 3 })
    for (let level = 1; level < 5; level++) game.upgrade(YOU, MAIN)
    game.spawn(0, 10, undefined, kind)
    game.advance(PATH - 1)
    game.castShield(YOU, BORDER)
    game.advance(4)

    expect(game.nodes[BORDER]).toMatchObject({ level: 3, energy: 50, isJammed: false })
    expect(game.collected).toBeCloseTo(10 * kind.worth)
  })

  it.each([spark, poison, rust, jammer])(
    'with a shield takes weak balls without $aftermath',
    (kind) => {
      const game = start({ level: 3, type: { shield: true } })
      hit(game, kind, 3)
      game.advance(2)
      expect(game.nodes[BORDER]).toMatchObject({ level: 3, energy: 53, isJammed: false })
    },
  )

  it.each([poison, rust, jammer])('has nothing of $aftermath left once it is lost', (kind) => {
    const game = start()
    hit(game, kind)
    hit(game, ORDINARY, 90)
    expect(game.nodes[BORDER]).toMatchObject({ owner: null, energy: 0, isJammed: false })
  })
})

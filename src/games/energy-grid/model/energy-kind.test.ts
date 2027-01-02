import { describe, expect, it } from 'vitest'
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
const ARMORED: NodeType = { ...TYPE, armor: 0.5 }
const SHIELD_NODE: NodeType = { ...TYPE, shield: true }

// Waves come in at the border, and go on to the main node.
const BORDER = 0
const MAIN = 1

/** The seconds that an ordinary ball needs for a path, and a bit more. */
const PATH = 5.1

/** A game with 50 energy in the node at the border, which is yours by default. */
function start(type: NodeType, level = 1, owner: Player | null = YOU): Game {
  const border: MapNode = { column: 0, row: 0, main: false, type, owner, energy: 50 }
  const game = new Game({
    nodes: [border, { ...border, type: TYPE, main: true, owner: YOU, energy: 100 }],
    paths: [[BORDER, MAIN]],
    spawns: [{ column: 0, row: -1, node: BORDER }],
  })
  for (let at = 1; at < level; at++) game.upgrade(YOU, BORDER)
  return game
}

/** What the node at the border, of this type and level, loses when energy of this kind hits it. */
function lossOf(type: NodeType, level: number, kind: EnergyKind, energy = 20): number {
  const game = start(type, level)
  game.spawn(0, energy, undefined, kind)
  game.advance(PATH)
  return 50 - (game.nodes[BORDER]?.energy ?? 0)
}

describe('regenerating energy', () => {
  const { growth, worth } = SPECIAL.regenerating

  it('grows evenly by a share of the charge that it came in with, on all of its paths', () => {
    const game = start(TYPE, 1, null)
    game.spawn(0, 20, undefined, SPECIAL.regenerating)
    game.advance(3)
    expect(game.balls[0]?.energy).toBeCloseTo(20 * (1 + 3 * growth))

    game.advance(4)
    expect(game.balls[0]).toMatchObject({ from: BORDER, to: MAIN })
    expect(game.balls[0]?.energy).toBeCloseTo(20 * (1 + 7 * growth))
  })

  it('is collected with what it gained, but only once it is destroyed', () => {
    const game = start(TYPE)
    game.spawn(0, 20, undefined, SPECIAL.regenerating)
    game.advance(3)
    expect(game.collected).toBeCloseTo(0)

    game.advance(3)
    expect(game.balls).toEqual([])
    const destroyed = 20 * (1 + 5 * growth)
    expect(game.nodes[BORDER]?.energy).toBeCloseTo(50 - destroyed)
    expect(game.collected).toBeCloseTo(destroyed * worth)
  })
})

describe('piercing energy', () => {
  it('ignores armor, but not shields', () => {
    expect(lossOf(ARMORED, 2, ORDINARY)).toBeCloseTo(10)
    expect(lossOf(ARMORED, 2, SPECIAL.armorPiercing)).toBeCloseTo(20)
    expect(lossOf(SHIELD_NODE, 2, SPECIAL.armorPiercing)).toBeCloseTo(10)
  })

  it('ignores shields, but not armor', () => {
    expect(lossOf(SHIELD_NODE, 2, ORDINARY)).toBeCloseTo(10)
    expect(lossOf(SHIELD_NODE, 2, SPECIAL.shieldPiercing)).toBeCloseTo(20)
    expect(lossOf(ARMORED, 2, SPECIAL.shieldPiercing)).toBeCloseTo(10)
  })

  it('is taken by a shield node if it is weak, but not if it ignores shields', () => {
    expect(lossOf(SHIELD_NODE, 2, SPECIAL.armorPiercing, 2)).toBeCloseTo(-2)
    expect(lossOf(SHIELD_NODE, 2, SPECIAL.shieldPiercing, 2)).toBeCloseTo(2)
  })

  it('gets through the shield that you cast only if it ignores shields', () => {
    for (const [kind, loss] of [
      [SPECIAL.armorPiercing, 0],
      [SPECIAL.shieldPiercing, 20],
    ] as const) {
      const game = start(TYPE)
      for (let level = 1; level < 5; level++) game.upgrade(YOU, MAIN)
      game.spawn(0, 20, undefined, kind)
      game.advance(PATH - 1)
      game.castShield(YOU, BORDER)
      game.advance(1)

      expect(game.nodes[BORDER]?.energy).toBeCloseTo(50 - loss)
      expect(game.balls).toEqual([])
    }
  })
})

describe('ghost energy', () => {
  it('flies through your balls', () => {
    const game = start(TYPE, 1, null)
    game.spawn(0, 20, undefined, SPECIAL.ghost)
    game.advance(PATH)
    game.discharge(YOU, MAIN, [BORDER])
    // They would meet in the middle of the path.
    game.advance(4)

    expect(game.balls.map(({ player, energy }) => [player, energy])).toEqual([
      [WAVES, 20],
      [YOU, 100],
    ])
  })

  it('is used up by your nodes as usual', () => {
    expect(lossOf(TYPE, 1, SPECIAL.ghost)).toBeCloseTo(20)
  })
})

import { describe, expect, it } from 'vitest'
import { BALL_SPEED } from './ball'
import { Game } from './game'
import { type NodeKind, type NodeType, YOU } from './map'
import type { EnergyNode } from './node'
import {
  buyPowerUp,
  NO_POWER_UPS,
  POWER_UP_IDS,
  POWER_UPS,
  type PowerUps,
  priceOf,
  returnPowerUps,
  type Savings,
  withPowerUps,
} from './power-ups'
import { SHIELD } from './shield'
import { SURVIVAL_MAP } from './survival-map'

const MAIN = SURVIVAL_MAP.nodes.findIndex(({ main }) => main)
const OUTER = MAIN + 1

function improved(powerUps: Partial<PowerUps>) {
  return withPowerUps(SURVIVAL_MAP, { ...NO_POWER_UPS, ...powerUps })
}

function typeOf(powerUps: Partial<PowerUps>, index: number, kind?: NodeKind): NodeType {
  const type = improved(powerUps).nodes[index]?.type as NodeType
  return type.choices.find((choice) => choice.kind === kind) ?? type
}

/** A game with a node of this kind at level 2, which is next to your main node. */
function gameWith(powerUps: Partial<PowerUps>, kind: NodeKind) {
  const game = new Game(improved(powerUps))
  const node = game.nodes[OUTER] as EnergyNode
  node.receive(YOU, 1000)
  node.receive(YOU, 1000)
  game.upgrade(
    YOU,
    OUTER,
    node.type.choices.find((choice) => choice.kind === kind),
  )
  return { game, node }
}

describe('power-ups', () => {
  it('change nothing without any', () => {
    const { nodes, shield } = improved({})

    expect(nodes.map(({ type }) => ({ ...type, choices: [] }))).toEqual(
      SURVIVAL_MAP.nodes.map(({ type }) => ({ ...type, choices: [] })),
    )
    expect(typeOf({}, OUTER, 'defense').armor).toBeCloseTo(0.2)
    expect(shield).toEqual(SHIELD)
  })

  it.each([
    ['the main node', MAIN, undefined, 30, 2],
    ['the other nodes', OUTER, undefined, 10, 1],
    ['what these can become', OUTER, 'cannon', 10, 1],
  ] as const)('improve the basic values of %s', (_, index, kind, capacity, production) => {
    const type = typeOf({ capacity: 5, production: 2, sending: 1, kept: 3 }, index, kind)

    expect(type.capacity).toBeCloseTo(capacity * 1.5)
    expect(type.production).toBeCloseTo(production * 1.2)
    expect(type.sending).toBeCloseTo(2.2)
    expect(type.kept).toBeCloseTo(0.65)
  })

  it('make upgrades cheaper, also compared to a higher capacity', () => {
    const { capacity, upgradeCost } = typeOf({ upgradeCost: 4, capacity: 10 }, MAIN)

    // 15 without power-ups.
    expect(capacity * upgradeCost).toBeCloseTo(12)
  })

  it('let a defense node hold off more', () => {
    // Each level adds 25% without power-ups.
    expect(gameWith({}, 'defense').node.damage).toBeCloseTo(1 / 1.25)
    expect(gameWith({ armor: 2 }, 'defense').node.damage).toBeCloseTo(1 / 1.3)
    expect(gameWith({ armor: 1000 }, 'defense').node.damage).toBeGreaterThan(0)
  })

  it('make the discharges of a cannon faster', () => {
    expect(typeOf({ dischargeSpeed: 5 }, OUTER, 'cannon').dischargeSpeed).toBeCloseTo(6)
    expect(typeOf({ dischargeSpeed: 5 }, OUTER).dischargeSpeed).toBe(1)
  })

  it('let the ordinary balls of a cannon fly faster, but not its discharges', () => {
    const { game, node } = gameWith({ ballSpeed: 5 }, 'cannon')
    node.receive(YOU, 1000)
    game.setRoute(YOU, OUTER, [MAIN])
    game.advance(0.1)

    expect(game.balls[0]?.speed).toBeCloseTo(BALL_SPEED * 2)
    expect(node.type.dischargeSpeed).toBe(3)
    expect(typeOf({ ballSpeed: 5 }, OUTER).ballSpeed).toBe(1)
  })

  it('let a shield node count as one of a higher level', () => {
    const { node } = gameWith({ shieldLevel: 2 }, 'shield')

    expect(node.damage).toBeCloseTo(1 / 4)
    expect(node.ownerOf({ player: YOU + 1, energy: 4 })).toBe(YOU)
    expect(node.ownerOf({ player: YOU + 1, energy: 5 })).toBe(YOU + 1)
  })

  it('let a link node make the other one stronger', () => {
    const { game } = gameWith({ linkBoost: 5 }, 'link')
    game.setLink(YOU, OUTER, MAIN)
    game.advance(0.1)

    expect(game.nodes[MAIN]?.capacity).toBeCloseTo(30 * 2.5)
  })

  it('improve the shield that you cast', () => {
    expect(improved({ castLasts: 2, castEvery: 3, castLevel: 1 }).shield).toEqual({
      level: 4,
      lasts: 7,
      every: 51,
    })
    const game = new Game(improved({ castLasts: 2, castLevel: 4 }))
    game.castShield(YOU, MAIN)

    expect(game.shields[0]).toMatchObject({ left: 7, wait: 60 })
  })

  it('keep their limits, where your shield lasts a third of the time', () => {
    const all = { ...NO_POWER_UPS }
    for (const id of POWER_UP_IDS) all[id] = Math.min(POWER_UPS[id].limit, 1000)
    const { shield } = improved(all)
    const type = typeOf(all, OUTER, 'defense')

    expect(shield).toEqual({ level: 1, lasts: 15, every: 45 })
    expect(type.kept).toBeCloseTo(1)
    expect(type.armor).toBeLessThan(1)
    expect(type.capacity * type.upgradeCost).toBeCloseTo(5)
  })
})

describe('buying power-ups', () => {
  it('costs more each time', () => {
    const savings = { energy: 2000, powerUps: NO_POWER_UPS }
    const once = buyPowerUp(savings, 'capacity')
    const twice = buyPowerUp(once, 'capacity')

    expect(once).toMatchObject({ energy: 1500, powerUps: { capacity: 1, production: 0 } })
    expect(twice).toMatchObject({ energy: 315, powerUps: { capacity: 2 } })
    expect(buyPowerUp(twice, 'capacity')).toBe(twice)
  })

  it('can be undone for all of them, which returns what they cost', () => {
    const before = { energy: 5000, powerUps: NO_POWER_UPS }
    let savings: Savings = before
    for (const id of ['capacity', 'capacity', 'armor'] as const) savings = buyPowerUp(savings, id)
    expect(savings.energy).toBe(2315)

    expect(returnPowerUps(savings)).toEqual(before)
  })

  it('ends at the limit', () => {
    const savings = { energy: 1e9, powerUps: { ...NO_POWER_UPS, castLevel: 4 } }

    expect(priceOf(savings.powerUps, 'castLevel')).toBeNull()
    expect(buyPowerUp(savings, 'castLevel')).toBe(savings)
  })
})

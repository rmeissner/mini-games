import { describe, expect, it } from 'vitest'
import { BALL_SPEED, Ball } from './ball'
import { choicesOf, type NodeType, type Player } from './map'
import { EnergyNode } from './node'

function node(
  owner: Player | null = null,
  energy = 0,
  changes: Partial<NodeType> = {},
): EnergyNode {
  const place = { column: 0, row: 0, main: false }
  const type: NodeType = {
    capacity: 10,
    production: 0.5,
    sending: 2,
    kept: 0.5,
    maxLevel: 5,
    boost: 0.2,
    armor: 0.1,
    upgradeCost: 1,
    kind: 'basic',
    ballSpeed: 1,
    dischargeSpeed: 1,
    shield: false,
    shieldBonus: 0,
    link: false,
    linkBoost: 1,
    choices: [],
    ...changes,
  }
  return new EnergyNode({ ...place, type, owner, energy }, 3)
}

const BASIC = node().type
const CHOICES = choicesOf(BASIC)
const [DEFENSE, CANNON, SHIELD] = CHOICES as [NodeType, NodeType, NodeType]

/** A full node of player 0 that can become a defense node or a cannon. */
function choosingNode(choices = CHOICES): EnergyNode {
  return node(0, 10, { choices })
}

/** A neutral node that holds energy of a player. */
function chargedNode(player: Player, energy: number): EnergyNode {
  const charged = node()
  charged.receive(player, energy)
  return charged
}

/** A node of player 0 that has been upgraded to the level, and then got the energy. */
function upgradedNode(level: number, energy = 0): EnergyNode {
  const upgraded = node(0)
  while (upgraded.level < level) {
    upgraded.receive(0, upgraded.capacity)
    upgraded.upgrade()
  }
  upgraded.receive(0, energy)
  return upgraded
}

describe('node', () => {
  it('produces up to its capacity while it is owned', () => {
    const owned = node(0)

    owned.produce(4)
    expect(owned.energy).toBe(2)
    owned.produce(100)
    expect(owned.energy).toBe(10)
  })

  it('gets exactly full from many small steps of production', () => {
    const owned = node(0)

    // 20 seconds in steps of 1/60 second, which is just enough to fill it.
    for (let step = 0; step < 20 * 60; step++) owned.produce(1 / 60)

    expect(owned.energy).toBe(10)
  })

  it('produces nothing while it is neutral', () => {
    const neutral = chargedNode(0, 3)

    neutral.produce(10)

    expect(neutral.energy).toBe(3)
  })

  it('gives off a ball every 30 steps while it sends and has the energy', () => {
    const sending = node(0, 2)
    expect(sending.nextBall()).toBeNull()

    sending.sendTo([1])
    expect(sending.nextBall()).toEqual(new Ball({ player: 0, from: 3, to: 1, energy: 1 }))
    for (let step = 1; step < 30; step++) expect(sending.nextBall()).toBeNull()
    expect(sending.nextBall()).not.toBeNull()

    expect(sending.energy).toBe(0)
    for (let step = 0; step < 60; step++) expect(sending.nextBall()).toBeNull()
  })

  it('sends and discharges by what its type can send', () => {
    const weak = node(0, 1)
    const strong = node(0, 1, { sending: 3 })
    expect([weak.canDischarge, strong.canDischarge]).toEqual([true, false])

    for (const sending of [weak, strong]) {
      sending.receive(0, 4)
      sending.sendTo([1])
    }

    expect(weak.nextBall()?.energy).toBe(1)
    expect(strong.nextBall()?.energy).toBe(1.5)
  })

  it('collects energy of its owner, and loses what does not fit', () => {
    const owned = node(0, 8)

    owned.receive(0, 5)

    expect(owned).toMatchObject({ owner: 0, energy: 10 })
  })

  it('is charged while neutral, and belongs to who fills it', () => {
    const neutral = chargedNode(2, 4)
    expect(neutral).toMatchObject({ owner: null, charger: 2, energy: 4 })

    neutral.receive(2, 7)

    expect(neutral).toMatchObject({ owner: 2, charger: null, energy: 5 })
  })

  it('cancels energy of another player before it is charged', () => {
    const neutral = chargedNode(0, 4)

    neutral.receive(1, 1)
    expect(neutral).toMatchObject({ charger: 0, energy: 3 })
    neutral.receive(2, 5)
    expect(neutral).toMatchObject({ owner: null, charger: 2, energy: 2 })
  })

  it('belongs to nobody once its energy is cancelled out', () => {
    const neutral = chargedNode(0, 4)

    neutral.receive(1, 4)

    expect(neutral).toMatchObject({ owner: null, charger: null, energy: 0 })
  })

  it('stays owned when an attack takes only a part or all of its energy', () => {
    const owned = node(0, 3)

    owned.receive(1, 2)
    expect(owned).toMatchObject({ owner: 0, energy: 1 })
    owned.receive(1, 1)
    expect(owned).toMatchObject({ owner: 0, charger: null, energy: 0 })
  })

  it('stays owned when the energy only differs by rounding', () => {
    const owned = node(0)
    // Ten times 0.1 is a bit less than 1.
    for (let step = 0; step < 10; step++) owned.receive(0, 0.1)

    owned.receive(1, 1)

    expect(owned).toMatchObject({ owner: 0, energy: 0 })
  })

  it('becomes neutral and is charged with the rest of a stronger attack', () => {
    const owned = node(0, 3)

    owned.receive(1, 5)

    expect(owned).toMatchObject({ owner: null, charger: 1, energy: 2 })
  })

  it('is taken at once by an attack that can also fill it', () => {
    const owned = node(0, 3)

    owned.receive(1, 20)

    expect(owned).toMatchObject({ owner: 1, charger: null, energy: 5 })
  })

  it.each([
    ['a neutral node by small balls', null, 0, Array<number>(10).fill(1)],
    ['a neutral node by one big ball', null, 0, [30]],
    ['a node of another player by small balls', 0, 3, Array<number>(13).fill(1)],
    ['a node of another player by one big ball', 0, 3, [30]],
  ])('keeps the share of its type after the capture of %s', (_, owner, energy, balls) => {
    const captured = node(owner, energy, { kept: 0.4 })

    for (const ball of balls) captured.receive(1, ball)

    expect(captured).toMatchObject({ owner: 1, charger: null, energy: 4 })
  })

  it.each([
    [1, 10, 0.5, 1, 1],
    [2, 20, 0.6, 1.2, 0.9],
    [3, 30, 0.7, 1.4, 0.81],
    [4, 40, 0.8, 1.6, 0.729],
    [5, 50, 0.9, 1.8, 0.6561],
  ])('has the values of level %i', (level, capacity, production, ball, damage) => {
    const attacked = upgradedNode(level, capacity)
    expect(attacked).toMatchObject({ level, capacity, energy: capacity })
    expect(attacked.production).toBeCloseTo(production)

    attacked.receive(1, 10)
    expect(attacked.energy).toBeCloseTo(capacity - 10 * damage)

    const sending = upgradedNode(level, 2)
    sending.sendTo([1])
    expect(sending.nextBall()?.energy).toBeCloseTo(ball)
  })

  it('uses up all energy for an upgrade, and keeps its flow', () => {
    const upgraded = node(0, 10)
    upgraded.sendTo([1])

    upgraded.upgrade()

    expect(upgraded).toMatchObject({ level: 2, energy: 0, flow: 1 })
  })

  it('can be upgraded before it is full if an upgrade costs only a share', () => {
    const upgraded = node(0, 5, { upgradeCost: 0.5 })

    upgraded.upgrade()

    expect(upgraded).toMatchObject({ level: 2, energy: 0 })
  })

  it('keeps the rest of its energy if an upgrade costs only a share', () => {
    const upgraded = node(0, 10, { upgradeCost: 0.5 })

    upgraded.upgrade()
    expect(upgraded).toMatchObject({ level: 2, capacity: 20, energy: 5 })

    upgraded.receive(0, 15)
    upgraded.upgrade()
    expect(upgraded).toMatchObject({ level: 3, capacity: 30, energy: 10 })
  })

  it.each([
    ['a node that is not full', node(0, 9.9)],
    ['a node with less than the share', node(0, 4.9, { upgradeCost: 0.5 })],
    ['a neutral node', chargedNode(0, 9)],
    ['a node at the highest level', upgradedNode(5, 50)],
  ])('does not upgrade %s', (_, other) => {
    const before = structuredClone(other)

    expect(other.canUpgrade).toBe(false)
    other.upgrade()

    expect(other).toEqual(before)
  })

  it('stays owned when an attack is just what its armor can take', () => {
    const attacked = upgradedNode(3, 30)

    attacked.receive(1, 30 / 0.81)

    expect(attacked).toMatchObject({ owner: 0, level: 3, energy: 0 })
  })

  it('is back at level 1 after a loss, and charged with the rest of the attack', () => {
    const attacked = upgradedNode(3, 30)

    attacked.receive(1, 40)

    expect(attacked).toMatchObject({ owner: null, charger: 1, level: 1, capacity: 10 })
    expect(attacked.energy).toBeCloseTo(40 - 30 / 0.81)
  })

  it('drops its route when it is lost', () => {
    const attacked = node(0, 3)
    attacked.sendTo([1, 2])

    attacked.receive(1, 5)

    expect(attacked.route).toEqual([])
  })

  it('is at level 1 after one ball that empties and captures it', () => {
    const attacked = upgradedNode(3, 30)

    attacked.receive(1, 60)

    expect(attacked).toMatchObject({ owner: 1, level: 1, energy: 5 })
  })

  it('becomes the chosen type, or the first choice, and keeps it', () => {
    const chosen = choosingNode()
    const unchosen = choosingNode()

    chosen.upgrade(CANNON)
    unchosen.upgrade()
    expect(chosen.type).toBe(CANNON)
    expect(unchosen.type).toBe(DEFENSE)

    chosen.receive(0, 20)
    chosen.upgrade()
    expect(chosen).toMatchObject({ level: 3, type: CANNON })
  })

  it.each([
    ['a type that is not one of its choices', choosingNode(), { ...CANNON }],
    ['a choice if its type has none', node(0, 10), CANNON],
  ])('does not upgrade to %s', (_, other, choice) => {
    const before = structuredClone(other)

    other.upgrade(choice)

    expect(other).toEqual(before)
  })

  it('does not take another choice at a later upgrade', () => {
    const upgraded = choosingNode()
    upgraded.upgrade(CANNON)
    upgraded.receive(0, 20)

    upgraded.upgrade(DEFENSE)

    expect(upgraded).toMatchObject({ level: 2, energy: 20, type: CANNON })
  })

  it('is back at its first type before it is filled, when it is captured', () => {
    // A choice that holds more, to tell which capacity counts.
    const big: NodeType = { ...DEFENSE, capacity: 20 }
    const attacked = choosingNode([big])
    const first = attacked.type
    attacked.upgrade(big)

    attacked.receive(1, 60)

    expect(attacked).toMatchObject({ owner: 1, level: 1, type: first, energy: 5 })
  })

  it('discharges a cannon ball that is 3 times as fast, and sends ordinary ones', () => {
    const cannon = choosingNode()
    cannon.upgrade(CANNON)
    cannon.receive(0, 20)
    cannon.sendTo([1])

    expect(cannon.nextBall()?.speed).toBe(BALL_SPEED)
    expect(cannon.discharge([1])?.speed).toBe(BALL_SPEED * 3)
  })

  it('produces half as much as a shield', () => {
    const shield = choosingNode()
    const defense = choosingNode()
    shield.upgrade(SHIELD)
    defense.upgrade(DEFENSE)

    expect(shield.production).toBeCloseTo(defense.production / 2)
  })

  it.each([2, 3, 4, 5])('blocks or weakens balls by its level as a shield of level %i', (level) => {
    const shield = choosingNode()
    shield.upgrade(SHIELD)
    while (shield.level < level) {
      shield.receive(0, shield.capacity)
      shield.upgrade()
    }

    expect(shield.ownerOf({ player: 1, energy: level })).toBe(0)
    expect(shield.ownerOf({ player: 1, energy: level + 0.1 })).toBe(1)
    expect(shield.ownerOf({ player: 0, energy: 1 })).toBe(0)

    // Of a stronger one, only a share arrives.
    shield.receive(0, 10)
    shield.receive(1, 10)
    expect(shield.energy).toBeCloseTo(10 - 10 / level)
  })

  it('has no shield as another type, or once it is lost', () => {
    const lost = choosingNode()
    lost.upgrade(SHIELD)
    lost.receive(1, 5)

    expect(lost.owner).toBeNull()
    expect(lost.ownerOf({ player: 1, energy: 1 })).toBe(1)
    expect(node(0, 10).ownerOf({ player: 1, energy: 1 })).toBe(1)
  })
})

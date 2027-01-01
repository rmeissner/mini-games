import { describe, expect, it } from 'vitest'
import { Ball } from './ball'
import type { NodeType, Player } from './level'
import { EnergyNode } from './node'

function node(
  owner: Player | null = null,
  energy = 0,
  changes: Partial<NodeType> = {},
): EnergyNode {
  const place = { column: 0, row: 0, main: false }
  const type = { capacity: 10, production: 0.5, sending: 2, kept: 0.5, ...changes }
  return new EnergyNode({ ...place, type, owner, energy }, 3)
}

/** A neutral node that holds energy of a player. */
function chargedNode(player: Player, energy: number): EnergyNode {
  const charged = node()
  charged.receive(player, energy)
  return charged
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

    sending.sendTo(1)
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
      sending.sendTo(1)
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
})

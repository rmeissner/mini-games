import { describe, expect, it } from 'vitest'
import { BALL_SPEED } from './ball'
import { Game } from './game'
import {
  COMPUTER,
  choicesOf,
  DIAMOND,
  type MapNode,
  type NodeType,
  type Path,
  type Player,
  YOU,
} from './map'
import type { EnergyNode } from './node'
import { STEP } from './step'

const TYPE: NodeType = {
  capacity: 10,
  production: 0,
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
}

function node(owner: Player | null, energy = 0, changes: Partial<MapNode> = {}): MapNode {
  const start = { column: 0, row: 0, main: false, type: TYPE }
  return { ...start, owner, energy, ...changes }
}

/**
 * Your main node 0 and that of the computer 2, both connected to each other and to node 1. Node 3
 * has no path. Nothing produces.
 */
function game(yours = node(YOU, 10), middle = node(null), theirs = node(COMPUTER, 10)): Game {
  const nodes = [{ ...yours, main: true }, middle, { ...theirs, main: true }, node(null)]
  const paths = [
    [0, 1],
    [1, 2],
    [0, 2],
  ] as const
  return new Game({ nodes, paths })
}

/**
 * The main nodes 0 of you and 1 of the computer are empty. Each of the given players attacks that of
 * the other one from another node, with just enough energy to make it fall.
 */
function duel(...attackers: Player[]): Game {
  const owners = [YOU, COMPUTER]
  const mains = owners.map((owner) => node(owner, 0, { main: true }))
  const others = owners.map((owner) => node(owner, 1))
  const paths: Path[] = [
    [2, 1],
    [3, 0],
  ]
  const fight = new Game({ nodes: [...mains, ...others], paths })
  if (attackers.includes(YOU)) fight.setRoute(YOU, 2, [1])
  if (attackers.includes(COMPUTER)) fight.setRoute(COMPUTER, 3, [0])
  return fight
}

/** The other one of the two players, or null for nobody. */
function other(player: Player | null): Player | null {
  if (player === null) return null
  return player === YOU ? COMPUTER : YOU
}

describe('game', () => {
  it('sends 2 balls of 1 energy per second', () => {
    const sending = game()
    sending.setRoute(YOU, 0, [2])

    sending.advance(2)

    expect(sending.balls).toHaveLength(4)
    expect(sending.balls[0]).toMatchObject({ player: YOU, energy: 1, from: 0, to: 2 })
    expect(sending.nodes[0]?.energy).toBe(6)
  })

  it('brings a ball to the other node in 5 seconds', () => {
    const sending = game()
    sending.setRoute(YOU, 0, [1])

    sending.advance(4.9)
    expect(sending.nodes[1]?.energy).toBe(0)
    sending.advance(0.1)
    expect(sending.nodes[1]).toMatchObject({ charger: YOU, energy: 1 })
  })

  it('passes on what an empty node produces, once it is enough for a ball', () => {
    const sending = game(node(YOU, 0, { type: { ...TYPE, production: 0.5 } }))
    sending.setRoute(YOU, 0, [1])

    sending.advance(1.9)
    expect(sending.balls).toHaveLength(0)
    sending.advance(0.1)
    expect(sending.balls).toHaveLength(1)
    expect(sending.nodes[0]?.energy).toBe(0)
  })

  it('changes and stops the flow, which never lets a node send faster', () => {
    const sending = game()
    sending.setRoute(YOU, 0, [1])
    sending.advance(0.1)

    sending.setRoute(YOU, 0, [])
    sending.setRoute(YOU, 0, [2])
    sending.advance(0.3)
    expect(sending.balls).toHaveLength(1)
    sending.advance(0.2)
    expect(sending.balls.map((ball) => ball.to)).toEqual([1, 2])

    sending.setRoute(YOU, 0, [])
    sending.advance(2)
    expect(sending.balls).toHaveLength(2)
  })

  it('ignores moves from nodes of others, and to nodes without a path', () => {
    const unchanged = game()

    unchanged.setRoute(COMPUTER, 0, [1])
    unchanged.setRoute(YOU, 1, [0])
    unchanged.setRoute(YOU, 0, [3])

    expect(unchanged.nodes.map(({ flow }) => flow)).toEqual([null, null, null, null])
  })

  it('returns where balls met, each place once', () => {
    const match = game()
    match.setRoute(YOU, 0, [2])
    match.setRoute(COMPUTER, 2, [0])

    // Each side sends its 10 balls, which all meet.
    const meetings = match.advance(15)

    expect(meetings).toHaveLength(10)
    expect(meetings[0]?.progress).toBeCloseTo(0.5)
    expect(match.advance(1)).toEqual([])
  })

  it('stops a lost node from sending, but not the balls that are on their way', () => {
    const attacked = game(node(YOU), node(YOU, 5))
    attacked.setRoute(YOU, 1, [0])
    attacked.setRoute(COMPUTER, 2, [1])

    // The node has sent all its 5 balls, and only the first one has arrived.
    attacked.advance(5.1)

    expect(attacked.nodes[1]).toMatchObject({ owner: null, charger: COMPUTER, flow: null })
    expect(attacked.balls.filter((ball) => ball.player === YOU)).toHaveLength(4)
    attacked.advance(5)
    expect(attacked.nodes[0]?.energy).toBe(5)
  })

  it('cancels out what arrives at a node at the same moment, in any order', () => {
    const owners = [YOU, YOU, YOU, COMPUTER, 2]

    for (const list of [owners, owners.toReversed()]) {
      const nodes = [node(null), ...list.map((owner) => node(owner, 1, { main: true }))]
      const charged = new Game({ nodes, paths: list.map((_, index): Path => [index + 1, 0]) })
      list.forEach((owner, index) => {
        charged.setRoute(owner, index + 1, [0])
      })
      charged.advance(5.1)

      expect(charged.nodes[0]).toMatchObject({ charger: YOU, energy: 1 })
    }
  })

  it.each([
    ['you', YOU, [YOU]],
    ['the computer', COMPUTER, [COMPUTER]],
    ['you when both fall at once', YOU, [YOU, COMPUTER]],
  ])('is won by %s', (_, winner, attackers) => {
    const fight = duel(...attackers)

    fight.advance(4.9)
    expect(fight.winner).toBeNull()
    fight.advance(0.2)
    expect(fight.winner).toBe(winner)
  })

  it('does not change anymore once it is over', () => {
    const over = duel(YOU)
    over.advance(6)
    const { nodes, balls, winner } = over
    const end = structuredClone({ nodes, balls, winner })

    over.setRoute(YOU, 2, [])
    over.advance(10)

    expect({ nodes: over.nodes, balls: over.balls, winner: over.winner }).toEqual(end)
  })

  it('does not depend on how the time is split', () => {
    const whole = new Game(DIAMOND)
    const split = new Game(DIAMOND)
    whole.setRoute(YOU, 8, [6])
    split.setRoute(YOU, 8, [6])

    whole.advance(10)
    for (let frame = 0; frame < 1000; frame++) split.advance(0.01)

    expect(split.nodes).toEqual(whole.nodes)
    expect(split.balls).toEqual(whole.balls)
  })

  it('stays mirrored while both sides do the mirrored moves', () => {
    // For each node of the diamond, the one at the same place on the other side.
    const mirror = [8, 6, 7, 3, 4, 5, 1, 2, 0]
    const match = new Game(DIAMOND)

    for (const [from, to] of [
      [8, 6],
      [6, 4],
      [8, 7],
      [7, 4],
      [4, 1],
    ] as const) {
      match.setRoute(YOU, from, [to])
      match.setRoute(COMPUTER, mirror[from] ?? 0, [mirror[to] ?? 0])
      match.advance(12)

      match.nodes.forEach((mine, index) => {
        expect(match.nodes[mirror[index] ?? 0]).toMatchObject({
          owner: other(mine.owner),
          charger: other(mine.charger),
          energy: mine.energy,
        })
      })
      const balls = match.balls.map((ball) => JSON.stringify(ball))
      const mirrored = match.balls.map((ball) =>
        JSON.stringify({
          ...ball,
          player: other(ball.player),
          from: mirror[ball.from],
          to: mirror[ball.to],
        }),
      )
      expect(mirrored.sort()).toEqual(balls.sort())
    }
  })

  it('upgrades only a node of the player', () => {
    const upgrading = game()

    upgrading.upgrade(COMPUTER, 0)
    expect(upgrading.nodes[0]).toMatchObject({ level: 1, energy: 10 })
    upgrading.upgrade(YOU, 0)
    expect(upgrading.nodes[0]).toMatchObject({ level: 2, energy: 0 })
  })

  it('upgrades to the chosen type, whose discharge may fly faster', () => {
    const type = { ...TYPE, choices: choicesOf(TYPE) }
    const upgrading = game(node(YOU, 10, { type }))

    upgrading.upgrade(YOU, 0, type.choices[1])
    expect(upgrading.nodes[0]?.type.kind).toBe('cannon')

    // Fills it again, as the upgrade has used up its energy.
    const cannon = upgrading.nodes[0] as EnergyNode
    cannon.receive(YOU, 20)
    upgrading.discharge(YOU, 0, [1])
    // A third of the 5 seconds that a stream takes.
    upgrading.advance(1.7)
    expect(upgrading.nodes[1]).toMatchObject({ owner: YOU })
  })

  describe('along a route', () => {
    /**
     * Your main node 0, then node 1 of yours, then node 2. The main node 3 of the computer has a
     * path to 1 and 2.
     */
    function line(middle = node(YOU, 5), end = node(null), start = node(YOU, 10)): Game {
      const theirs = node(COMPUTER, 10, { main: true })
      const paths: Path[] = [
        [0, 1],
        [1, 2],
        [1, 3],
        [2, 3],
      ]
      return new Game({ nodes: [{ ...start, main: true }, middle, end, theirs], paths })
    }

    it('lets balls pass own nodes, which it does not change', () => {
      const sending = line()
      const before = structuredClone(sending.nodes[1])
      sending.setRoute(YOU, 0, [1, 2])

      // 5 seconds for each path.
      sending.advance(9.9)
      expect(sending.nodes[2]?.energy).toBe(0)
      sending.advance(0.1)

      expect(sending.nodes[2]).toMatchObject({ charger: YOU, energy: 1 })
      expect(sending.nodes[1]).toEqual(before)
    })

    it.each([
      ['a shield', { shield: true }],
      ['a link', { link: true }],
    ])('lets balls pass %s as they are', (_, changes) => {
      const sending = line(node(YOU, 5, { type: { ...TYPE, ...changes } }))
      sending.setLink(YOU, 1, 0)
      sending.setRoute(YOU, 0, [1, 2])

      sending.advance(5)

      expect(sending.balls[0]).toMatchObject({ from: 1, to: 2, energy: 1 })
      expect(sending.nodes[1]?.energy).toBe(5)
    })

    it('leaves the route of a node on the way, which goes on as without it', () => {
      const sending = line()
      const alone = line()
      for (const either of [sending, alone]) either.setRoute(YOU, 1, [3])
      sending.setRoute(YOU, 0, [1, 2])

      sending.advance(7)
      alone.advance(7)

      expect(sending.nodes[1]).toEqual(alone.nodes[1])
      expect(sending.balls.filter((ball) => ball.from === 1 && ball.to === 2)).not.toEqual([])
    })

    it.each([
      // 6 takes all 5, and leaves 1 in the neutral node, which the first ball cancels out.
      ['neutral', 6, { owner: null, charger: null, energy: 0 }],
      ['of the computer', 100, { owner: COMPUTER, energy: 4 }],
    ])(
      'lets balls arrive at a node on the way that is %s, until it is yours',
      (_, attack, left) => {
        const sending = line()
        sending.setRoute(YOU, 0, [1, 2])
        const middle = sending.nodes[1] as EnergyNode
        middle.receive(COMPUTER, attack)

        sending.advance(5)
        expect(middle).toMatchObject(left)
        expect(sending.balls.filter((ball) => ball.from === 1)).toEqual([])
        expect(sending.nodes[0]?.route).toEqual([1, 2])

        middle.receive(YOU, 100)
        sending.advance(0.5)
        expect(sending.balls.filter((ball) => ball.from === 1)).toMatchObject([{ to: 2 }])
      },
    )

    it('lets balls meet on a later path', () => {
      const sending = line(node(YOU, 5), node(COMPUTER, 1), node(YOU, 1))
      sending.setRoute(YOU, 0, [1, 2])
      sending.advance(5)

      sending.discharge(COMPUTER, 2, [1])
      const meetings = sending.advance(2.5)

      expect(meetings).toMatchObject([{ from: 1, to: 2 }])
      expect(meetings[0]?.progress).toBeCloseTo(0.5)
      expect(sending.balls).toEqual([])
    })

    it('takes a discharge along it, at the speed of a cannon', () => {
      const cannon = node(YOU, 10, { type: { ...TYPE, dischargeSpeed: 3 } })
      const sending = line(node(YOU, 5), node(null), cannon)

      sending.discharge(YOU, 0, [1, 2])
      // A third of the 5 seconds for each path.
      sending.advance(1.7)
      expect(sending.balls).toMatchObject([{ from: 1, to: 2, energy: 10, speed: BALL_SPEED * 3 }])
      sending.advance(1.7)

      expect(sending.nodes[2]).toMatchObject({ owner: YOU, energy: 5 })
      expect(sending.nodes[1]?.energy).toBe(5)
    })

    it.each([
      ['starts without a path', [3]],
      ['has a gap later', [1, 2, 3]],
      ['visits a node twice', [1, 2, 1]],
      ['leads back to its node', [1, 2, 0]],
    ])('is not set or discharged along if it %s', (_, route) => {
      const own = [node(YOU, 10, { main: true }), node(YOU, 10), node(YOU, 10)]
      const others = [node(null), node(COMPUTER, 10, { main: true })]
      const paths: Path[] = [
        [0, 1],
        [1, 2],
        [2, 0],
        [1, 3],
        [1, 4],
        [3, 4],
      ]
      const sending = new Game({ nodes: [...own, ...others], paths })
      sending.setRoute(YOU, 0, [2])

      sending.setRoute(YOU, 0, route)
      sending.discharge(YOU, 0, route)

      expect(sending.nodes[0]).toMatchObject({ route: [2], energy: 10 })
      expect(sending.balls).toEqual([])
    })

    it('takes the nodes of others on the way, and goes on once they are yours', () => {
      const own = { type: { ...TYPE, production: 2 } }
      const sending = line(node(COMPUTER, 2), node(null), node(YOU, 10, own))

      sending.setRoute(YOU, 0, [1, 2])
      // 2 for the node of the computer, and 10 to fill it, with 2 each second.
      sending.advance(10)
      expect(sending.nodes[1]).toMatchObject({ owner: null, charger: YOU })
      expect(sending.nodes[2]?.energy).toBe(0)
      sending.advance(10)

      // What it got by the capture is left, as the next balls pass it.
      expect(sending.nodes[1]).toMatchObject({ owner: YOU, energy: 5 })
      expect(sending.nodes[2]?.charger).toBe(YOU)
      expect(sending.nodes[0]?.route).toEqual([1, 2])
    })

    it('ends a discharge at the first node on the way that is not yours', () => {
      const sending = line(
        node(null),
        node(null),
        node(YOU, 20, { type: { ...TYPE, capacity: 20 } }),
      )

      sending.discharge(YOU, 0, [1, 2])
      sending.advance(5)

      expect(sending.nodes[1]).toMatchObject({ owner: YOU, energy: 5 })
      expect(sending.balls).toEqual([])
    })

    it('is not discharged along if it is empty', () => {
      const sending = line()
      sending.setRoute(YOU, 0, [1])

      sending.discharge(YOU, 0, [])

      expect(sending.nodes[0]).toMatchObject({ route: [1], energy: 10 })
      expect(sending.balls).toEqual([])
    })
  })

  describe('with a shield of level 2', () => {
    /** Your shield is node 1, and all others belong to the computer and send balls of 1. */
    function shielded(energy: number): Game {
      const center = node(YOU, 10, { type: { ...TYPE, choices: choicesOf(TYPE) } })
      const nodes = [center, ...[1, 2, 3].map(() => node(COMPUTER, 10))]
      // Both need a main node to be in the game.
      const mains = [node(YOU, 10, { main: true }), node(COMPUTER, 10, { main: true })]
      const paths = [1, 2, 3].map((from): Path => [from, 0])
      const started = new Game({ nodes: [...nodes, ...mains], paths })
      started.upgrade(YOU, 0, center.type.choices[2])
      ;(started.nodes[0] as EnergyNode).receive(YOU, energy)
      return started
    }

    it('is charged by weak balls, also by many that arrive together', () => {
      const attacked = shielded(4)
      for (const from of [1, 2, 3]) attacked.setRoute(COMPUTER, from, [0])

      // The first ball of each arrives.
      attacked.advance(5.1)

      expect(attacked.nodes[0]).toMatchObject({ owner: YOU, energy: 7 })
    })

    it('takes half of the damage of a stronger ball', () => {
      const attacked = shielded(12)
      attacked.discharge(COMPUTER, 1, [0])

      attacked.advance(5.1)

      expect(attacked.nodes[0]).toMatchObject({ owner: YOU, energy: 7 })
    })
  })

  describe('with links', () => {
    const LINK: NodeType = { ...TYPE, link: true }

    /**
     * Nodes 0, 1 and 2 are yours, where 0 and 1 can link, and have a path to each other and to 2.
     * Node 3 of the computer has a path to all of them. 4 and 5 are the main nodes, far away.
     */
    function linked(changes: Partial<NodeType> = {}): Game {
      const own = [node(YOU, 10, { type: LINK }), node(YOU, 10, { type: LINK })]
      const target = node(YOU, 10, { type: { ...TYPE, ...changes } })
      const mains = [node(YOU, 10, { main: true }), node(COMPUTER, 10, { main: true })]
      const paths: Path[] = [
        [0, 1],
        [0, 2],
        [1, 2],
        [0, 3],
        [1, 3],
        [2, 3],
      ]
      const started = new Game({ nodes: [...own, target, node(COMPUTER, 10), ...mains], paths })
      started.upgrade(YOU, 0)
      started.upgrade(YOU, 1)
      return started
    }

    it('makes a node stronger in all its values', () => {
      const linking = linked({ production: 1 })
      linking.setLink(YOU, 0, 2)
      linking.advance(STEP)

      expect(linking.nodes[0]?.linkedTo).toBe(2)
      expect(linking.nodes[2]).toMatchObject({ capacity: 20, production: 2, damage: 0.5 })
      // A ball has the energy of half a second.
      linking.setRoute(YOU, 2, [3])
      linking.advance(STEP)
      expect(linking.balls).toMatchObject([{ energy: 2 }])
    })

    it('adds up links, by the level of each', () => {
      const linking = linked()
      ;(linking.nodes[1] as EnergyNode).receive(YOU, 20)
      linking.upgrade(YOU, 1)
      linking.setLink(YOU, 0, 2)
      linking.setLink(YOU, 1, 2)
      linking.advance(STEP)

      // 1 more for level 2, and 2 more for level 3.
      expect(linking.nodes[2]?.capacity).toBe(40)
    })

    it.each([
      ['a node that cannot link', YOU, 2, 0],
      ['a node of another player', COMPUTER, 0, 2],
      ['a target of another player', YOU, 0, 3],
      ['a target without a path', YOU, 0, 4],
      ['a target that links itself', YOU, 0, 1],
      ['a target that does not exist', YOU, 0, 9],
    ])('does not link with %s', (_, player, from, to) => {
      const linking = linked()

      linking.setLink(player, from, to)

      expect(linking.nodes[from]?.linkedTo).toBeNull()
    })

    it('loses the energy that does not fit anymore when a link ends', () => {
      const linking = linked()
      linking.setLink(YOU, 0, 2)
      linking.advance(STEP)
      ;(linking.nodes[2] as EnergyNode).receive(YOU, 20)
      expect(linking.nodes[2]?.energy).toBe(20)

      linking.setLink(YOU, 0, null)
      linking.advance(STEP)

      expect(linking.nodes[2]).toMatchObject({ capacity: 10, energy: 10 })
    })

    it('ends the link when the linking node is lost', () => {
      const linking = linked()
      linking.setLink(YOU, 0, 2)
      linking.discharge(COMPUTER, 3, [0])
      linking.advance(5.1)

      expect(linking.nodes[0]).toMatchObject({ owner: COMPUTER, linkedTo: null })
      expect(linking.nodes[2]?.capacity).toBe(10)
    })

    it('ends the link when the linked node is lost, at its first capacity', () => {
      const linking = linked()
      linking.setLink(YOU, 0, 2)
      linking.advance(STEP)
      ;(linking.nodes[2] as EnergyNode).receive(COMPUTER, 100)
      linking.advance(STEP)

      expect(linking.nodes[0]?.linkedTo).toBeNull()
      expect(linking.nodes[2]).toMatchObject({ owner: COMPUTER, capacity: 10, energy: 5 })
    })

    it('ends the link when the linked node becomes one that links', () => {
      const linking = linked({ choices: [LINK] })
      linking.setLink(YOU, 0, 2)
      linking.upgrade(YOU, 2)
      linking.advance(STEP)

      expect(linking.nodes[2]?.type.link).toBe(true)
      expect(linking.nodes[0]?.linkedTo).toBeNull()
    })
  })

  it('does not upgrade once it is over', () => {
    const over = game(node(YOU, 10), node(YOU, 10), node(COMPUTER))
    over.discharge(YOU, 0, [2])
    over.advance(5)
    expect(over.winner).toBe(YOU)

    over.upgrade(YOU, 1)

    expect(over.nodes[1]).toMatchObject({ level: 1, energy: 10 })
  })

  it('discharges all energy as one ball, and keeps the empty node', () => {
    const sending = game()

    sending.discharge(YOU, 0, [1])

    expect(sending.balls).toMatchObject([{ player: YOU, from: 0, to: 1, energy: 10 }])
    expect(sending.nodes[0]).toMatchObject({ owner: YOU, energy: 0 })
  })

  it('breaks through a stream of small balls, and arrives with the rest', () => {
    const sending = game(node(YOU, 15, { type: { ...TYPE, capacity: 30 } }))
    sending.setRoute(COMPUTER, 2, [0])
    sending.advance(1)

    sending.discharge(YOU, 0, [2])
    sending.advance(5)

    expect(sending.nodes[0]?.owner).toBe(YOU)
    // 10 small balls have used up 10 of the 15.
    expect(sending.nodes[2]).toMatchObject({ charger: YOU, energy: 5 })
  })

  it('takes a node with a discharge', () => {
    const sending = game()

    sending.discharge(YOU, 0, [1])
    sending.advance(5)

    expect(sending.nodes[1]).toMatchObject({ owner: YOU, energy: 5 })
  })

  it('cannot take one empty node after the other with discharges', () => {
    const yours = node(YOU, 10, { main: true })
    const theirs = node(COMPUTER, 0, { main: true })
    const paths = [
      [0, 1],
      [1, 2],
    ] as const
    const chain = new Game({ nodes: [yours, node(null), node(null), theirs], paths })
    chain.discharge(YOU, 0, [1])
    chain.advance(5)

    chain.discharge(YOU, 1, [2])
    chain.advance(5)

    expect(chain.nodes[2]).toMatchObject({ owner: null, charger: YOU, energy: 5 })
  })

  it.each([
    ['a node with less than 1 energy', node(YOU, 0.9), 0, 1],
    ['a node of the computer', node(YOU, 10), 2, 1],
    ['along no path', node(YOU, 10), 0, 3],
  ])('does not discharge %s', (_, yours, from, to) => {
    const sending = game(yours)
    const nodes = structuredClone(sending.nodes)

    sending.discharge(YOU, from, [to])

    expect(sending.balls).toEqual([])
    expect(sending.nodes).toEqual(nodes)
  })

  it('sends nothing after a discharge, and collects again', () => {
    const sending = game(node(YOU, 10, { type: { ...TYPE, production: 2 } }))
    sending.setRoute(YOU, 0, [1])

    sending.discharge(YOU, 0, [2])
    sending.advance(1)

    expect(sending.nodes[0]?.flow).toBeNull()
    expect(sending.balls).toHaveLength(1)
    expect(sending.nodes[0]?.energy).toBeCloseTo(2)
  })
})

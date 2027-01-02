import { describe, expect, it } from 'vitest'
import { moveComputer } from './computer'
import { type Difficulty, STRATEGIES } from './difficulty'
import { Game } from './game'
import {
  COMPUTER,
  choicesOf,
  DIAMOND,
  MAPS,
  type MapNode,
  type NodeType,
  type Path,
  type Player,
  YOU,
} from './map'
import type { EnergyNode } from './node'

function node(owner: Player | null = null, energy = 0, capacity = 10): MapNode {
  const type: NodeType = {
    capacity,
    production: 0,
    sending: 2,
    kept: 0.5,
    // Most tests are about sending, which a node that saves for an upgrade does not do.
    maxLevel: 1,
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
  return { column: 0, row: 0, main: false, type, owner, energy }
}

/** A node of the computer that can be upgraded. */
function upgradable(energy: number): MapNode {
  const start = node(COMPUTER, energy)
  return { ...start, type: { ...start.type, maxLevel: 5 } }
}

/** The node 0 of the computer, next to all the others. */
function star(mine: MapNode, ...others: MapNode[]): Game {
  const paths = others.map((_, index): Path => [0, index + 1])
  return new Game({ nodes: [mine, ...others], paths })
}

/** Lets energy of a player arrive at a node, without waiting for balls. */
function charge(game: Game, index: number, player: Player, energy: number): void {
  const node = game.nodes[index] as EnergyNode
  node.receive(player, energy)
}

/** Where the node 0 of the computer sends to. */
function choice(game: Game): number | null | undefined {
  moveComputer(game, COMPUTER)
  return game.nodes[0]?.flow
}

/** For each node, where it sends to. */
function flowsOf(game: Game): (number | null)[] {
  return game.nodes.map(({ flow }) => flow)
}

/** For each node, the route that it sends along. */
function routesOf(game: Game): (readonly number[])[] {
  return game.nodes.map(({ route }) => route)
}

/** Four nodes in a line. The two in the middle belong to the computer. */
function line(first: Player | null, last: Player | null): Game {
  const nodes = [node(first), node(COMPUTER), node(COMPUTER), node(last)]
  const paths: Path[] = [
    [0, 1],
    [1, 2],
    [2, 3],
  ]
  return new Game({ nodes, paths })
}

describe('computer', () => {
  const mine = node(COMPUTER, 5)

  it('sends to the neighbor that needs the least energy to take', () => {
    expect(choice(star(mine, node(null, 0, 20), node(null, 0, 10)))).toBe(2)
  })

  it('counts its own energy in a neutral node as help', () => {
    const game = star(mine, node(null, 0, 10), node(null, 0, 20))
    charge(game, 2, COMPUTER, 15)

    expect(choice(game)).toBe(2)
  })

  it('counts energy of others in a neutral node as in the way', () => {
    const game = star(mine, node(null, 0, 10), node(null, 0, 12))
    charge(game, 1, YOU, 3)

    expect(choice(game)).toBe(2)
  })

  it('has to empty and then fill a node of others', () => {
    expect(choice(star(mine, node(YOU, 3), node(null, 0, 12)))).toBe(2)
    expect(choice(star(mine, node(YOU, 1), node(null, 0, 12)))).toBe(1)
  })

  it('only has to empty the main node of others', () => {
    expect(choice(star(mine, node(null, 0, 12), { ...node(YOU, 11), main: true }))).toBe(2)
  })

  it('counts the armor of an upgraded node of others', () => {
    const theirs = node(YOU, 10)
    const upgradable = { ...theirs, type: { ...theirs.type, maxLevel: 2 } }
    const game = star(mine, upgradable, node(null, 0, 20.5))
    // Level 2, so it takes 10 / 0.9 to empty it, and then 10 to fill it.
    game.upgrade(YOU, 1)
    charge(game, 1, YOU, 10)

    expect(choice(game)).toBe(2)
  })

  it('prefers a free node to one that another player sends to', () => {
    const nodes = [
      { ...node(COMPUTER, 5), main: true },
      node(),
      node(null, 0, 10.5),
      { ...node(YOU, 5), main: true },
    ]
    // Your node is only next to the first of the two free ones.
    const paths: Path[] = [
      [0, 1],
      [0, 2],
      [3, 1],
    ]
    const game = new Game({ nodes, paths })
    game.setRoute(YOU, 3, [1])
    game.advance(0.1)

    expect(choice(game)).toBe(2)
  })

  it('lets the weakest node take a free node when all others are contested', () => {
    // Nodes 0 and 1 are both next to your nearly empty node 2, and to a free one.
    const nodes = [
      { ...node(COMPUTER, 5), main: true },
      node(COMPUTER, 5),
      node(YOU, 1),
      node(null, 0, 20),
      node(null, 0, 20),
    ]
    const paths: Path[] = [
      [0, 2],
      [1, 2],
      [0, 3],
      [1, 4],
    ]
    const strong = { ...node().type, production: 1 }
    const game = new Game({ nodes: nodes.map((n, i) => (i ? n : { ...n, type: strong })), paths })

    moveComputer(game, COMPUTER)

    expect(flowsOf(game).slice(0, 2)).toEqual([2, 4])
  })

  it('takes the first of equally good neighbors', () => {
    expect(choice(star(mine, node(), node()))).toBe(1)
  })

  it.each([
    ['discharges if that takes the target, and keeps sending there', 12, [1], 1],
    ['does not discharge with just too little', 11, [], 1],
  ])('%s', (_, energy, sent, flow) => {
    const game = star(node(COMPUTER, energy, 20), node())

    expect(choice(game)).toBe(flow)
    expect(game.balls.map(({ to }) => to)).toEqual(sent)
  })

  it('only fills half of a node of others with a discharge', () => {
    // It takes 2 to empty it, and 5 to fill half of it.
    const game = star(node(COMPUTER, 8.5, 20), node(YOU, 2))

    moveComputer(game, COMPUTER)

    expect(game.balls).toHaveLength(1)
  })

  it('counts what a node of others produces until the ball arrives', () => {
    // It takes 2 to empty it and 5 to fill half of it, but 5 seconds later 5 more.
    const theirs = node(YOU, 2)
    const producing = { ...theirs, type: { ...theirs.type, production: 1 } }
    const game = star(node(COMPUTER, 12.5, 20), producing)

    moveComputer(game, COMPUTER)

    expect(game.balls).toEqual([])
  })

  it.each([
    ['does not discharge while attacked from another side', 2, 0],
    ['discharges at a node whose balls come in', 1, 1],
  ])('%s', (_, attacker, discharged) => {
    // The main nodes are next to each other, so that the game goes on.
    const nodes = [
      { ...node(COMPUTER, 40, 40), main: true },
      node(YOU, 1),
      { ...node(YOU, 30, 30), main: true },
    ]
    const paths: Path[] = [
      [0, 1],
      [0, 2],
    ]
    const game = new Game({ nodes, paths })
    game.setRoute(YOU, attacker, [0])
    game.advance(0.1)

    moveComputer(game, COMPUTER)

    expect(game.balls.filter(({ player }) => player === COMPUTER)).toHaveLength(discharged)
  })

  it.each([
    ['stops a nearly empty node that is under attack', 2, YOU, null],
    ['keeps sending from a filled node under attack', 3, YOU, 1],
    ['keeps sending while its own balls come in', 2, COMPUTER, 2],
  ])('%s', (_, energy, sender, expected) => {
    const attacked = { ...node(COMPUTER, energy), main: true }
    // The last one is out of reach. Without a main node of yours, the game would be over.
    const nodes = [
      attacked,
      { ...node(sender, 1), main: true },
      node(),
      { ...node(YOU), main: true },
    ]
    const paths: Path[] = [
      [0, 1],
      [0, 2],
    ]
    const game = new Game({ nodes, paths })
    // A ball is on its way from node 1.
    game.setRoute(sender, 1, [0])
    game.advance(0.1)
    game.setRoute(COMPUTER, 0, [2])

    expect(choice(game)).toBe(expected)
  })

  it.each([
    ['saves energy for the first upgrade', 5, 1, null],
    ['upgrades a full node, which then sends', 10, 2, 1],
    ['discharges instead of an upgrade if that takes a node', 10, 1, null, 5],
  ])('%s', (_, energy, level, flow, capacity = 10) => {
    const game = star(upgradable(energy), node(null, 0, capacity))

    expect(choice(game)).toBe(flow)
    expect(game.nodes[0]?.level).toBe(level)
    expect(game.balls).toHaveLength(level === 1 && energy === 10 ? 1 : 0)
  })

  it('sends from a node with an upgrade, and does not upgrade it again', () => {
    const game = star(upgradable(10), node(null, 0, 30))
    game.upgrade(COMPUTER, 0)
    charge(game, 0, COMPUTER, 15)

    expect(choice(game)).toBe(1)
    expect(game.nodes[0]?.level).toBe(2)
  })

  it('upgrades a full node again', () => {
    const game = star(upgradable(10), node(null, 0, 30))
    game.upgrade(COMPUTER, 0)
    charge(game, 0, COMPUTER, 100)

    expect(choice(game)).toBe(1)
    expect(game.nodes[0]?.level).toBe(3)
  })

  it.each([
    ['does not save under attack', 9, 1, 1],
    ['upgrades a full node under attack, and then stops to fill it again', 10, 2, null],
  ])('%s', (_, energy, level, flow) => {
    const attacked = { ...upgradable(energy), main: true }
    const game = star(attacked, { ...node(YOU, 9), main: true })
    game.setRoute(YOU, 1, [0])
    game.advance(0.1)

    expect(choice(game)).toBe(flow)
    expect(game.nodes[0]?.level).toBe(level)
  })

  it.each<[string, Difficulty, boolean, number | null]>([
    ['sends from level 2 on normal', 'normal', false, 1],
    ['saves for level 3 on hard', 'hard', false, null],
    ['sends from a main node at level 2 on hard', 'hard', true, 1],
  ])('%s', (_, difficulty, main, flow) => {
    const game = star({ ...upgradable(10), main }, node(null, 0, 30))
    game.upgrade(COMPUTER, 0)
    charge(game, 0, COMPUTER, 15)

    moveComputer(game, COMPUTER, STRATEGIES[difficulty])

    expect(game.nodes[0]?.flow).toBe(flow)
    expect(game.nodes[0]?.level).toBe(2)
  })

  it('sends from behind the front only to the next node on easy', () => {
    const game = line(null, COMPUTER)

    moveComputer(game, COMPUTER, STRATEGIES.easy)

    expect(routesOf(game)).toEqual([[], [0], [1], [2]])
  })

  it('sends from inner nodes the shortest way to the front', () => {
    // A chain 0 - 1 - 2 - 3 - 4, and a longer way from 0 over 5, 6 and 7 to 3.
    const game = new Game({
      nodes: Array.from({ length: 8 }, (_, index) => node(index === 4 ? null : COMPUTER)),
      paths: [
        [0, 5],
        [5, 6],
        [6, 7],
        [7, 3],
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    })

    moveComputer(game, COMPUTER)

    expect(flowsOf(game)).toEqual([1, 2, 3, 4, null, 6, 7, 3])
  })

  it('turns around without ever letting two of its nodes send to each other', () => {
    const before = line(null, COMPUTER)
    moveComputer(before, COMPUTER)
    expect(flowsOf(before)).toEqual([null, 0, 1, 2])

    // The last node is lost, which stops it, and the first one is taken.
    const after = line(COMPUTER, null)
    after.setRoute(COMPUTER, 1, [0])
    after.setRoute(COMPUTER, 2, [1])
    moveComputer(after, COMPUTER)

    expect(flowsOf(after)).toEqual([1, 2, 3, null])
  })

  it('sends from behind the front over it to its target, and from the front only there', () => {
    const game = new Game({
      nodes: [node(COMPUTER), node(COMPUTER), node(COMPUTER), node()],
      paths: [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
    })

    moveComputer(game, COMPUTER)

    expect(routesOf(game)).toEqual([[1, 2, 3], [2, 3], [3], []])
  })

  it('changes the route when the target of the front changes', () => {
    const game = new Game({
      nodes: [node(COMPUTER), node(COMPUTER), node(null, 0, 10), node(null, 0, 20)],
      paths: [
        [0, 1],
        [1, 2],
        [1, 3],
      ],
    })
    moveComputer(game, COMPUTER)
    expect(game.nodes[0]?.route).toEqual([1, 2])

    charge(game, 3, COMPUTER, 15)
    moveComputer(game, COMPUTER)

    expect(game.nodes[0]?.route).toEqual([1, 3])
  })

  it('gives the same moves in the same situation', () => {
    // Two ways that are equally short from node 0 to the front.
    const nodes = [node(COMPUTER), node(COMPUTER), node(COMPUTER), node(COMPUTER), node()]
    const paths: Path[] = [
      [0, 2],
      [0, 1],
      [2, 3],
      [1, 3],
      [3, 4],
    ]
    const moves = [new Game({ nodes, paths }), new Game({ nodes, paths })].map((game) => {
      moveComputer(game, COMPUTER)
      const first = routesOf(game)
      moveComputer(game, COMPUTER)
      return [first, routesOf(game)]
    })

    const expected = [[1, 3, 4], [3, 4], [3, 4], [4], []]
    expect(moves).toEqual([
      [expected, expected],
      [expected, expected],
    ])
  })

  it('stops a node that has nothing to do', () => {
    const game = new Game({ nodes: [node(COMPUTER), node(COMPUTER)], paths: [[0, 1]] })
    game.setRoute(COMPUTER, 0, [1])

    expect(choice(game)).toBeNull()
  })

  it('moves only its own nodes, whatever number it has', () => {
    const game = new Game({
      nodes: [node(YOU, 5), node(2, 5), node()],
      paths: [
        [0, 2],
        [1, 2],
        [0, 1],
      ],
    })

    moveComputer(game, 2)

    expect(flowsOf(game)).toEqual([null, 2, null])
  })

  it('makes the mirrored moves on the other side', () => {
    // For each node of the diamond, the one at the same place on the other side.
    const mirror = [8, 6, 7, 3, 4, 5, 1, 2, 0]
    const owners = [COMPUTER, COMPUTER, null, null, null, null, null, null, YOU]
    // The same, seen from the other side.
    const swapped = [COMPUTER, null, null, null, null, null, YOU, null, YOU]
    const [game, mirrored] = [owners, swapped].map((list) => {
      const nodes = DIAMOND.nodes.map((start, index) => ({
        ...start,
        type: { ...start.type, maxLevel: 1 },
        owner: list[index] ?? null,
      }))
      return new Game({ nodes, paths: DIAMOND.paths })
    }) as [Game, Game]

    moveComputer(game, COMPUTER)
    moveComputer(mirrored, YOU)

    expect(flowsOf(game).slice(0, 2)).toEqual([2, 3])
    expect([mirrored.nodes[8]?.flow, mirrored.nodes[6]?.flow]).toEqual([mirror[2], mirror[3]])
  })

  describe.each(MAPS)('on the map "$name"', (map) => {
    it.each(Object.entries(STRATEGIES))('wins on %s if you do nothing', (_, strategy) => {
      const game = new Game(map, () => 0)

      for (let seconds = 0; seconds < 120 && game.winner === null; seconds += strategy.moveEvery) {
        moveComputer(game, COMPUTER, strategy)
        game.advance(strategy.moveEvery)
      }

      expect(game.winner).toBe(COMPUTER)
    })
  })

  describe('with a shield', () => {
    const MAIN = 0
    const LOW = 1
    const HIGH = 2
    const YOURS = 3

    /**
     * The main node of the computer with two nodes next to it, and your main node, which has a path
     * to all three. Upgrades are free, and both main nodes get to their given level.
     */
    function besieged(level: number, yourLevel = 1): Game {
      const free = (start: MapNode): MapNode => ({
        ...start,
        type: { ...start.type, maxLevel: 5, upgradeCost: 0, boost: 0, armor: 0 },
      })
      const nodes = [
        free({ ...node(COMPUTER, 5, 30), main: true }),
        node(COMPUTER, 5),
        free(node(COMPUTER, 5)),
        free({ ...node(YOU, 30, 30), main: true }),
      ]
      const paths: Path[] = [
        [MAIN, LOW],
        [MAIN, HIGH],
        [MAIN, YOURS],
        [LOW, YOURS],
        [HIGH, YOURS],
      ]
      const game = new Game({ nodes, paths })
      for (let have = 1; have < level; have++) game.upgrade(COMPUTER, MAIN)
      for (let have = 1; have < yourLevel; have++) game.upgrade(YOU, YOURS)
      game.upgrade(COMPUTER, HIGH)
      return game
    }

    /** Lets you discharge this energy at a node of the computer. */
    function attack(game: Game, index: number, energy: number): void {
      const yours = game.nodes[YOURS] as EnergyNode
      yours.receive(YOU, 1000)
      // Leaves only as much as the attack is to have.
      yours.receive(COMPUTER, yours.energy - energy)
      game.discharge(YOU, YOURS, [index])
    }

    function shielded(game: Game): number | null | undefined {
      moveComputer(game, COMPUTER)
      return game.shields.find(({ player }) => player === COMPUTER)?.node
    }

    it.each([
      ['a node that would be lost', [[LOW, 6]], LOW],
      ['no node that holds', [[LOW, 5]], null],
      [
        'the one with the highest level',
        [
          [LOW, 6],
          [HIGH, 6],
        ],
        HIGH,
      ],
      [
        'the main node first',
        [
          [HIGH, 6],
          [MAIN, 6],
        ],
        MAIN,
      ],
    ])('casts it on %s', (_, attacks, expected) => {
      const game = besieged(5)
      for (const [index = 0, energy = 0] of attacks) attack(game, index, energy)

      expect(shielded(game)).toBe(expected)
    })

    it('cannot cast it before its main node is at level 5', () => {
      const game = besieged(4)
      attack(game, MAIN, 6)

      expect(shielded(game)).toBeNull()
    })

    it.each([
      ['sends from a main node at level 2', 4, 1],
      ['saves for a shield of its own once you have one', 5, null],
    ])('%s', (_, yourLevel, flow) => {
      const nodes = [
        { ...upgradable(10), main: true },
        { ...upgradable(0), owner: YOU, main: true },
      ]
      const game = new Game({ nodes, paths: [[0, 1]] })
      game.upgrade(COMPUTER, 0)
      for (let level = 1; level < yourLevel; level++) {
        charge(game, 1, YOU, 1000)
        game.upgrade(YOU, 1)
      }
      charge(game, 1, YOU, 1000)
      charge(game, 0, COMPUTER, 5)

      moveComputer(game, COMPUTER)

      expect(game.nodes[0]?.flow).toBe(flow)
    })
  })

  describe('with types of nodes', () => {
    /** A full node of a player that is upgraded to this kind, and then holds the given energy. */
    function become(game: Game, index: number, kind: string, energy = 0): void {
      const { owner, type } = game.nodes[index] as EnergyNode
      const choice = type.choices.find((other) => other.kind === kind)
      game.upgrade(owner as Player, index, choice)
      charge(game, index, owner as Player, energy)
    }

    /** A full node that can still choose its type. */
    function choosing(owner: Player, production = 0): MapNode {
      const start = node(owner, 10)
      const type = { ...start.type, production, maxLevel: 2, boost: 1 }
      return { ...start, type: { ...type, choices: choicesOf(type) } }
    }

    function kindsOf(game: Game): string[] {
      return game.nodes.map(({ type }) => type.kind)
    }

    it('links next to its main node first, then defends there, and has cannons elsewhere', () => {
      const main = { ...node(COMPUTER, 5), main: true }
      const [a, b, c] = [choosing(COMPUTER), choosing(COMPUTER), choosing(COMPUTER)]
      const paths: Path[] = [
        [0, 1],
        [0, 2],
        [2, 3],
      ]
      const game = new Game({ nodes: [main, a, b, c, { ...node(YOU), main: true }], paths })

      moveComputer(game, COMPUTER)
      expect(kindsOf(game)).toEqual(['basic', 'link', 'defense', 'cannon', 'basic'])

      // The link is set with the next move.
      moveComputer(game, COMPUTER)
      expect(game.nodes[1]?.linkedTo).toBe(0)
    })

    it('links to the node that produces the most if the main node is not next to it', () => {
      const game = star(choosing(COMPUTER), choosing(COMPUTER, 1), choosing(COMPUTER, 2))
      become(game, 0, 'link')

      moveComputer(game, COMPUTER)

      expect(game.nodes[0]?.linkedTo).toBe(2)
    })

    it('does not send to a shield that blocks its balls, but to another node', () => {
      const only = star(mine, choosing(YOU))
      become(only, 1, 'shield')
      const both = star(mine, choosing(YOU), node(YOU, 9))
      become(both, 1, 'shield')

      expect(choice(only)).toBeNull()
      expect(choice(both)).toBe(2)
    })

    it('sends only to the front if a shield behind it would block its own balls', () => {
      // The balls of node 1 are strong enough for the shield of node 2, those of node 0 are not.
      const strong = { ...node(COMPUTER), type: { ...node().type, sending: 6 } }
      const game = new Game({
        nodes: [node(COMPUTER), strong, choosing(YOU)],
        paths: [
          [0, 1],
          [1, 2],
        ],
      })
      become(game, 2, 'shield')

      moveComputer(game, COMPUTER)

      expect(game.nodes.slice(0, 2).map(({ route }) => route)).toEqual([[1], [2]])
    })

    it('helps another node if it is full and cannot break the shield next to it', () => {
      // Node 0 is next to the shield 1 and to the own node 2, which is next to the neutral node 3.
      const game = new Game({
        nodes: [node(COMPUTER, 9), choosing(YOU), node(COMPUTER), node(null, 0, 30)],
        paths: [
          [0, 1],
          [0, 2],
          [2, 3],
        ],
      })
      become(game, 1, 'shield', 20)
      // Not full yet, so it collects for a discharge.
      expect(choice(game)).toBeNull()

      charge(game, 0, COMPUTER, 1)
      moveComputer(game, COMPUTER)

      expect(game.nodes[0]?.route).toEqual([2, 3])
    })

    it('sends nothing to a full node that cannot break a shield', () => {
      const game = new Game({
        nodes: [node(COMPUTER), node(COMPUTER, 9), choosing(YOU)],
        paths: [
          [0, 1],
          [1, 2],
        ],
      })
      become(game, 2, 'shield', 20)
      expect(choice(game)).toBe(1)

      charge(game, 1, COMPUTER, 1)

      expect(choice(game)).toBeNull()
    })

    it.each([1, 2])('breaks strong shields from a main node at level %i', (mainLevel) => {
      // You have all but the upper three nodes, with shields in the middle, and do nothing.
      const game = new Game(DIAMOND)
      function own(index: number, player: Player, level: number, kind: string): void {
        if (game.nodes[index]?.owner !== player) charge(game, index, player, 1000)
        charge(game, index, player, 1000)
        while ((game.nodes[index]?.level ?? level) < level) become(game, index, kind, 1000)
      }
      own(0, COMPUTER, mainLevel, 'basic')
      own(1, COMPUTER, 2, 'link')
      own(2, COMPUTER, 2, 'defense')
      for (const index of [3, 4, 5]) own(index, YOU, 5, 'shield')
      for (const index of [6, 7]) own(index, YOU, 5, 'link')
      own(8, YOU, 4, 'basic')
      for (const index of [6, 7]) game.setLink(YOU, index, 8)

      for (let seconds = 0; seconds < 300 && game.winner === null; seconds += 2) {
        moveComputer(game, COMPUTER)
        game.advance(2)
      }

      expect(game.winner).toBe(COMPUTER)
    })

    it('discharges at a shield, and sends nothing after it', () => {
      const game = star(node(COMPUTER, 20, 20), choosing(YOU))
      become(game, 1, 'shield', 5)

      expect(choice(game)).toBeNull()
      expect(game.balls).toMatchObject([{ to: 1, energy: 20 }])
    })

    it('knows that the discharge of a cannon leaves less time to produce', () => {
      // Produces 5 until an ordinary discharge arrives, and a third of that until a fast one does.
      const theirs = { ...node(YOU, 5, 20), type: { ...node(YOU, 5, 20).type, production: 1 } }
      const cannon = star(choosing(COMPUTER), { ...theirs, main: true })
      become(cannon, 0, 'cannon', 9)
      const defense = star(choosing(COMPUTER), { ...theirs, main: true })
      become(defense, 0, 'defense', 9)

      moveComputer(cannon, COMPUTER)
      moveComputer(defense, COMPUTER)

      expect(cannon.balls).toHaveLength(1)
      expect(defense.balls).toHaveLength(0)
    })
  })
})

import { describe, expect, it } from 'vitest'
import { moveComputer } from './computer'
import { Game } from './game'
import { COMPUTER, LEVEL_1, type LevelNode, type Path, type Player, YOU } from './level'
import type { EnergyNode } from './node'

function node(owner: Player | null = null, energy = 0, capacity = 10): LevelNode {
  const type = {
    capacity,
    production: 0,
    sending: 2,
    kept: 0.5,
    maxLevel: 5,
    boost: 0.2,
    armor: 0.1,
  }
  return { column: 0, row: 0, main: false, type, owner, energy }
}

/** The node 0 of the computer, next to all the others. */
function star(mine: LevelNode, ...others: LevelNode[]): Game {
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

  it('takes the first of equally good neighbors', () => {
    expect(choice(star(mine, node(), node()))).toBe(1)
  })

  it.each([
    ['stops a nearly empty node that is under attack', 2, YOU, null],
    ['keeps sending from a filled node under attack', 3, YOU, 1],
    ['keeps sending while its own balls come in', 2, COMPUTER, 2],
  ])('%s', (_, energy, sender, expected) => {
    // Two main nodes, as the game would be over otherwise.
    const attacked = { ...node(COMPUTER, energy), main: true }
    const game = star(attacked, { ...node(sender, 1), main: true }, node())
    // A ball is on its way from node 1.
    game.setFlow(sender, 1, 0)
    game.advance(0.1)
    game.setFlow(COMPUTER, 0, 2)

    expect(choice(game)).toBe(expected)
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
    after.setFlow(COMPUTER, 1, 0)
    after.setFlow(COMPUTER, 2, 1)
    moveComputer(after, COMPUTER)

    expect(flowsOf(after)).toEqual([1, 2, 3, null])
  })

  it('stops a node that has nothing to do', () => {
    const game = new Game({ nodes: [node(COMPUTER), node(COMPUTER)], paths: [[0, 1]] })
    game.setFlow(COMPUTER, 0, 1)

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
    // For each node of Level 1, the one at the same place on the other side.
    const mirror = [8, 6, 7, 3, 4, 5, 1, 2, 0]
    const owners = [COMPUTER, COMPUTER, null, null, null, null, null, null, YOU]
    // The same, seen from the other side.
    const swapped = [COMPUTER, null, null, null, null, null, YOU, null, YOU]
    const [game, mirrored] = [owners, swapped].map((list) => {
      const nodes = LEVEL_1.nodes.map((start, index) => ({ ...start, owner: list[index] ?? null }))
      return new Game({ nodes, paths: LEVEL_1.paths })
    }) as [Game, Game]

    moveComputer(game, COMPUTER)
    moveComputer(mirrored, YOU)

    expect(flowsOf(game).slice(0, 2)).toEqual([2, 3])
    expect([mirrored.nodes[8]?.flow, mirrored.nodes[6]?.flow]).toEqual([mirror[2], mirror[3]])
  })

  it('wins Level 1 against a player who does nothing', () => {
    const game = new Game(LEVEL_1)

    for (let seconds = 0; seconds < 120 && game.winner === null; seconds += 2) {
      moveComputer(game, COMPUTER)
      game.advance(2)
    }

    expect(game.winner).toBe(COMPUTER)
  })
})

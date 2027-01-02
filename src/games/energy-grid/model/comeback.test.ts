import { expect, it } from 'vitest'
import { moveComputer } from './computer'
import { STRATEGIES, type Strategy } from './difficulty'
import { Game } from './game'
import { COMPUTER, DIAMOND, type MapNode, type NodeKind, type Path, type Player, YOU } from './map'
import type { EnergyNode } from './node'

// A board of a real game, in which you have only the last three nodes. The one in front of them can
// be captured, but the strong nodes of the computer around it take it back each time.
const FRONT = 7
const LINK = 8
const CANNON = 9
const MAIN = 10

const BOARD: readonly {
  owner: Player
  level: number
  energy: number
  kind?: NodeKind
  main?: boolean
  link?: number
}[] = [
  { owner: COMPUTER, level: 2, energy: 1, main: true },
  { owner: COMPUTER, level: 3, energy: 0, kind: 'link', link: 0 },
  { owner: COMPUTER, level: 3, energy: 0, kind: 'shield' },
  { owner: COMPUTER, level: 4, energy: 2, kind: 'cannon' },
  { owner: COMPUTER, level: 3, energy: 2, kind: 'cannon' },
  { owner: COMPUTER, level: 5, energy: 21, kind: 'cannon' },
  { owner: COMPUTER, level: 3, energy: 0, kind: 'cannon' },
  { owner: COMPUTER, level: 1, energy: 1 },
  { owner: YOU, level: 5, energy: 2, kind: 'link', link: CANNON },
  { owner: YOU, level: 5, energy: 200, kind: 'cannon' },
  { owner: YOU, level: 5, energy: 73, main: true },
]

const PATHS: readonly Path[] = [
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 3],
  [3, 4],
  [3, 5],
  [3, 6],
  [4, 5],
  [5, 6],
  [4, FRONT],
  [5, FRONT],
  [6, FRONT],
  [FRONT, CANNON],
  [LINK, CANNON],
  [LINK, MAIN],
  [CANNON, MAIN],
]

function typeOf(main: boolean): MapNode['type'] {
  const { type } = DIAMOND.nodes.find((node) => node.main === main) as MapNode
  // An upgrade uses all energy, so that each node starts with exactly the energy of the board.
  return { ...type, upgradeCost: 1 }
}

function startBoard(): Game {
  const nodes = BOARD.map(({ owner, main = false }): MapNode => {
    return { column: 0, row: 0, main, owner, energy: 0, type: typeOf(main) }
  })
  const game = new Game({ nodes, paths: PATHS })
  BOARD.forEach(({ owner, level, energy, kind }, index) => {
    const node = game.nodes[index] as EnergyNode
    const choice = node.type.choices.find((type) => type.kind === kind)
    while (node.level < level) {
      node.receive(owner, node.capacity)
      game.upgrade(owner, index, node.level === 1 ? choice : undefined)
    }
    node.receive(owner, energy)
  })
  BOARD.forEach(({ owner, link }, index) => {
    if (link !== undefined) game.setLink(owner, index, link)
  })
  return game
}

/**
 * All your nodes send to the front for a minute, which is upgraded whenever that is possible.
 * Returns the highest level that it gets to, and how often it is lost.
 */
function playFront(strategy: Strategy, usesShield: boolean) {
  const game = startBoard()
  const routes = { [LINK]: [CANNON, FRONT], [CANNON]: [FRONT], [MAIN]: [CANNON, FRONT] }
  for (const [from, route] of Object.entries(routes)) game.setRoute(YOU, Number(from), route)

  let highest = 0
  let lost = 0
  for (let tenth = 0; tenth < 600; tenth++) {
    if (tenth % (strategy.moveEvery * 10) === 0) moveComputer(game, COMPUTER, strategy)
    const wasYours = game.nodes[FRONT]?.owner === YOU
    game.advance(0.1)
    const front = game.nodes[FRONT]
    if (front?.owner !== YOU) {
      if (wasYours) lost++
      continue
    }
    if (usesShield) game.castShield(YOU, FRONT)
    game.upgrade(YOU, FRONT)
    highest = Math.max(highest, front.level)
  }
  return { highest, lost }
}

it.each(Object.entries(STRATEGIES))(
  'a shield turns a lost position around on %s',
  (_, strategy) => {
    const without = playFront(strategy, false)
    const shielded = playFront(strategy, true)

    expect(without.highest).toBeLessThan(3)
    expect(shielded.highest).toBeGreaterThanOrEqual(3)
    expect(shielded.lost).toBeLessThan(without.lost)
  },
)

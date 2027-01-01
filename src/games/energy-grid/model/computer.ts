// The moves of the computer player. It reads the game and sets flows like a player does. It looks
// only at the current state, without randomness, so the same situation gives the same moves.

import type { Game, ReadonlyGame } from './game'
import type { Player } from './level'
import type { ReadonlyNode } from './node'

/** With less energy than this, a node that is under attack stops sending to collect again. */
const NEARLY_EMPTY = 3

/** Decides for each node of the player where it sends to, or that it stops. */
export function moveComputer(game: Game, player: Player): void {
  const steps = stepsToFront(game, player)
  game.nodes.forEach((node, index) => {
    if (node.owner === player) game.setFlow(player, index, target(game, player, index, steps))
  })
}

/** Where a node of the player should send to, or null for nowhere. */
function target(
  game: ReadonlyGame,
  player: Player,
  from: number,
  steps: ReadonlyMap<number, number>,
): number | null {
  if (isInDanger(game, player, from)) return null
  return easiestToTake(game, player, from) ?? towardsFront(game, from, steps)
}

function isInDanger(game: ReadonlyGame, player: Player, index: number): boolean {
  const attacked = game.balls.some((ball) => ball.to === index && ball.player !== player)
  return attacked && (game.nodes[index]?.energy ?? 0) < NEARLY_EMPTY
}

/** The neighbors of a node, in the order of the nodes, so that it breaks ties. */
function neighbors(game: ReadonlyGame, node: number): number[] {
  return [...game.nodes.keys()].filter((other) => game.hasPath(node, other))
}

/**
 * The neighbor that the player does not own and that needs the least energy to take, or null if
 * the player owns all neighbors.
 */
function easiestToTake(game: ReadonlyGame, player: Player, from: number): number | null {
  let easiest: number | null = null
  let least = Number.POSITIVE_INFINITY
  for (const index of neighbors(game, from)) {
    const node = game.nodes[index]
    if (node === undefined || node.owner === player) continue
    const needed = energyToTake(node, player)
    if (needed < least) {
      easiest = index
      least = needed
    }
  }
  return easiest
}

/**
 * Own energy in a neutral node already counts. Otherwise what the node holds has to be used up
 * first, and then it has to be filled. Emptying the main node of another player is enough to beat
 * them.
 */
function energyToTake(node: ReadonlyNode, player: Player): number {
  if (node.main && node.owner !== null) return node.energy
  return node.charger === player ? node.capacity - node.energy : node.energy + node.capacity
}

/**
 * For each node of the player, over how many paths through own nodes it is from the front: the own
 * nodes next to a node that is not owned.
 */
function stepsToFront(game: ReadonlyGame, player: Player): Map<number, number> {
  const front = [...game.nodes.keys()].filter(
    (index) => game.nodes[index]?.owner === player && easiestToTake(game, player, index) !== null,
  )
  const steps = new Map(front.map((index) => [index, 0]))
  // A map also visits the entries that are added while going through it, the closest ones first.
  for (const [index, count] of steps) {
    for (const next of neighbors(game, index)) {
      if (game.nodes[next]?.owner === player && !steps.has(next)) steps.set(next, count + 1)
    }
  }
  return steps
}

/**
 * The next node on a shortest way to the front. It is always closer to the front than this one, so
 * two nodes never send to each other.
 */
function towardsFront(
  game: ReadonlyGame,
  from: number,
  steps: ReadonlyMap<number, number>,
): number | null {
  const own = steps.get(from)
  if (own === undefined) return null
  return neighbors(game, from).find((next) => steps.get(next) === own - 1) ?? null
}

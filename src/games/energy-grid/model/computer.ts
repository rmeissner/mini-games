// The moves of the computer player. It reads the game, and sends, discharges, upgrades, links and
// casts its shield like a player does. It looks only at the current state, without randomness, so
// the same situation gives the same moves.

import { BALL_SPEED, type ReadonlyBall } from './ball'
import { STRATEGIES, type Strategy } from './difficulty'
import type { Game, ReadonlyGame } from './game'
import type { NodeType, Player } from './map'
import type { ReadonlyNode } from './node'
import { SHIELD } from './shield'

/** With less energy than this, a node that is under attack stops sending to collect again. */
const NEARLY_EMPTY = 3
/** A discharge needs more than this on top of what takes the target, to be on the safe side. */
const SPARE_ENERGY = 1
/** How much of a node of others a discharge has to fill, as the stream after it fills the rest. */
const FILLED_BY_DISCHARGE = 0.5
/**
 * The main node saves energy until this level. In simulated games, a higher one was worse. But once
 * another player can cast a shield, it saves for one too, which did not win fewer games.
 */
const MAIN_SAVES_UNTIL_LEVEL = 2

/**
 * Decides for each node of the player whether it discharges or upgrades, and where it sends to, or
 * that it stops. A node that saves for an upgrade does not send, but still discharges if that takes
 * a node, as growing is worth more. A node that has the energy for an upgrade always gets it, even if
 * it did not save for that.
 */
export function moveComputer(
  game: Game,
  player: Player,
  strategy: Strategy = STRATEGIES.normal,
): void {
  setLinks(game, player)
  castShield(game, player)
  const targets = targetsOf(game, player)
  const steps = stepsToFront(game, player, targets)
  const others = withoutStuck(game, player, targets)
  const stepsToOthers = stepsToFront(game, player, others)
  game.nodes.forEach((node, index) => {
    if (node.owner !== player) return
    const target = targets.get(index)
    const saving = isSaving(game, player, index, strategy)
    const discharged = target !== undefined && dischargeToTake(game, player, index, target)
    if (saving && !node.canUpgrade) {
      game.setRoute(player, index, [])
      return
    }
    if (discharged) return
    // Also under attack, as a full node would lose what it still gets.
    game.upgrade(player, index, chooseType(game, player, index))
    if (isInDanger(game, player, index)) game.setRoute(player, index, [])
    else {
      const route = routeOf(game, index, targets, steps)
      const useful = isStuck(game, player, index, route)
        ? routeOf(game, index, others, stepsToOthers)
        : route
      const reached = strategy.usesRoutes ? useful : useful.slice(0, 1)
      sendUnlessBlocked(game, player, index, reached)
    }
  })
}

/** Links each node that can link to the main node, or else to the one that produces the most. */
function setLinks(game: Game, player: Player): void {
  game.nodes.forEach((node, index) => {
    if (node.owner !== player || !node.type.link) return
    const [best] = game.nodes
      .filter((other) => game.canLink(index, other.index))
      .sort((a, b) => Number(b.main) - Number(a.main) || b.production - a.production)
    game.setLink(player, index, best?.index ?? null)
  })
}

/**
 * Casts the shield on a node that would be lost to what is on the way to it. The main node comes
 * first, as the game depends on it, and then the one with the highest level.
 */
function castShield(game: Game, player: Player): void {
  const [first] = game.nodes
    .filter(({ index }) => game.canShield(player, index) && isLosing(game, player, index))
    .sort((a, b) => Number(b.main) - Number(a.main) || b.level - a.level)
  if (first) game.castShield(player, first.index)
}

/** Whether a node of the player has too little energy for the attack that is on the way to it. */
function isLosing(game: ReadonlyGame, player: Player, index: number): boolean {
  const node = game.nodes[index]
  if (node?.owner !== player) return false
  return energyOf(attackOn(game, player, index)) * node.damage > node.energy
}

/**
 * What a node becomes, by its place: next to the main node, the first one links and all others
 * defend. Those further away are cannons. In simulated games, this was about as good as only
 * defending against a player who stops at level 2, and better against one who goes on to level 3.
 */
function chooseType(game: ReadonlyGame, player: Player, index: number): NodeType | undefined {
  const own = game.nodes.filter((node) => node.owner === player)
  const isNextToMain = own.some((node) => node.main && game.hasPath(index, node.index))
  const nextToMain = own.some((node) => node.type.link) ? 'defense' : 'link'
  const kind = isNextToMain ? nextToMain : 'cannon'
  return game.nodes[index]?.type.choices.find((type) => type.kind === kind)
}

/**
 * Sends along a route. If a shield at its end would only be charged by that, sends to the next own
 * node instead, which collects the energy, or stops if the shield is next to it.
 */
function sendUnlessBlocked(
  game: Game,
  player: Player,
  from: number,
  route: readonly number[],
): void {
  const end = route.at(-1)
  const isCharging = end !== undefined && isBlocked(game, player, from, end)
  const nextOwn = route.length > 1 ? route.slice(0, 1) : []
  game.setRoute(player, from, isCharging ? nextOwn : route)
}

/** Whether ordinary balls from one node to another would become energy of someone else. */
function isBlocked(game: ReadonlyGame, player: Player, from: number, to: number): boolean {
  const energy = game.nodes[from]?.ballEnergy ?? 0
  return game.nodes[to]?.ownerOf({ player, energy }) !== player
}

/** Whether a node should collect energy to be upgraded. Not under attack, as it would then be empty. */
function isSaving(game: ReadonlyGame, player: Player, index: number, strategy: Strategy): boolean {
  const node = game.nodes[index]
  if (node === undefined || attackOn(game, player, index).length > 0) return false
  const until = node.main ? levelOfMain(game, player) : strategy.saveUntilLevel
  return node.level < Math.min(until, node.type.maxLevel)
}

/** Until which level the main node of the player saves, see `MAIN_SAVES_UNTIL_LEVEL`. */
function levelOfMain(game: ReadonlyGame, player: Player): number {
  const isBehind = game.shields.some((shield) => shield.player !== player && shield.isUnlocked)
  return isBehind ? SHIELD.level : MAIN_SAVES_UNTIL_LEVEL
}

/**
 * Discharges a node if that takes the target, and then keeps sending there, unless a shield blocks
 * that, as a stream is the best defence of an empty node. false, and nothing happens, if it does not.
 */
function dischargeToTake(game: Game, player: Player, from: number, to: number): boolean {
  const node = game.nodes[from]
  const goal = game.nodes[to]
  if (node === undefined || goal === undefined) return false
  const attack = attackOn(game, player, from)
  // The empty node would be lost. Balls from the target are met by the discharge on the way.
  if (attack.some((ball) => ball.from !== to)) return false
  const needed = energyOf(attack) + energyToDischarge(game, player, node, goal)
  if (node.energy <= needed + SPARE_ENERGY) return false
  game.discharge(player, from, [to])
  // Only now, as a discharge clears the route.
  sendUnlessBlocked(game, player, from, [to])
  return true
}

function isInDanger(game: ReadonlyGame, player: Player, index: number): boolean {
  const attacked = attackOn(game, player, index).length > 0
  return attacked && (game.nodes[index]?.energy ?? 0) < NEARLY_EMPTY
}

/** The balls of other players that are on their way to a node. */
function attackOn(game: ReadonlyGame, player: Player, index: number): ReadonlyBall[] {
  return game.balls.filter((ball) => ball.to === index && ball.player !== player)
}

function energyOf(balls: readonly ReadonlyBall[]): number {
  return balls.reduce((total, ball) => total + ball.energy, 0)
}

/** The neighbors of a node, in the order of the nodes, so that it breaks ties. */
function neighbors(game: ReadonlyGame, node: number): number[] {
  return [...game.nodes.keys()].filter((other) => game.hasPath(node, other))
}

/**
 * The neighbor that the player does not own and that needs the least energy to take, or null if
 * the player owns all neighbors. One with a shield that blocks is taken only if there is no other.
 */
function easiestToTake(game: ReadonlyGame, player: Player, from: number): number | null {
  const others = neighbors(game, from).filter((index) => game.nodes[index]?.owner !== player)
  const open = others.filter((index) => !isBlocked(game, player, from, index))
  let easiest: number | null = null
  let least = Number.POSITIVE_INFINITY
  for (const index of open.length > 0 ? open : others) {
    const node = game.nodes[index]
    if (node === undefined) continue
    const needed = energyToTake(game, player, node)
    if (needed < least) {
      easiest = index
      least = needed
    }
  }
  return easiest
}

/**
 * Own energy in a neutral node already counts. Otherwise what the node holds has to be used up
 * first, and then it has to be filled. What others send to a neutral node is in the way too, as two
 * players would else send to the same nodes forever. A node of others is back at level 1 once it is
 * empty. Emptying the main node of another player is enough to beat them.
 */
function energyToTake(game: ReadonlyGame, player: Player, node: ReadonlyNode): number {
  if (node.owner === null) {
    const inTheWay = energyOf(attackOn(game, player, node.index))
    const own = node.charger === player
    return inTheWay + (own ? node.capacity - node.energy : node.energy + node.capacity)
  }
  const emptying = node.energy / node.damage
  return node.main ? emptying : emptying + node.type.capacity
}

/** Like `energyToTake`, but a node of others goes on producing until the discharge arrives. */
function energyToDischarge(
  game: ReadonlyGame,
  player: Player,
  from: ReadonlyNode,
  node: ReadonlyNode,
): number {
  if (node.owner === null) return energyToTake(game, player, node)
  const seconds = 1 / (BALL_SPEED * from.type.dischargeSpeed)
  const held = Math.min(node.capacity, node.energy + node.production * seconds)
  const emptying = held / node.damage
  return node.main ? emptying : emptying + node.type.capacity * FILLED_BY_DISCHARGE
}

/**
 * For each node of the player at the front, i.e. next to a node that is not owned, the neighbor
 * that it should take. That is the one that is easiest to take. But if all of them are contested,
 * the node with the least income takes a free one, as the player would else stop growing. A single
 * node stays in the fight.
 */
function targetsOf(game: ReadonlyGame, player: Player): Map<number, number> {
  const targets = new Map<number, number>()
  game.nodes.forEach((node, index) => {
    const easiest = node.owner === player ? easiestToTake(game, player, index) : null
    if (easiest !== null) targets.set(index, easiest)
  })
  const isGrowing = [...targets.values()].some((target) => isFree(game, player, target))
  if (isGrowing || targets.size < 2) return targets

  let least = Number.POSITIVE_INFINITY
  let change: [number, number] | null = null
  for (const from of targets.keys()) {
    const free = neighbors(game, from).find((next) => isFree(game, player, next))
    const added = incomeOf(game, player, from)
    if (free === undefined || added >= least) continue
    least = added
    change = [from, free]
  }
  return change === null ? targets : targets.set(...change)
}

/**
 * The targets without those of stuck nodes. These help the others instead, as if they were behind
 * the front.
 */
function withoutStuck(
  game: ReadonlyGame,
  player: Player,
  targets: ReadonlyMap<number, number>,
): Map<number, number> {
  return new Map([...targets].filter(([from, target]) => !isStuck(game, player, from, [target])))
}

/**
 * Whether the route of a node leads to a shield that blocks its balls, and the last own node on the
 * way, which could collect them for a discharge, is full and still has too little.
 */
function isStuck(
  game: ReadonlyGame,
  player: Player,
  from: number,
  route: readonly number[],
): boolean {
  const end = route.at(-1)
  const front = route.at(-2) ?? from
  if (end === undefined || !game.nodes[front]?.isFull) return false
  return isBlocked(game, player, from, end)
}

/** Whether a node is neutral, and no other player has energy in it or on the way to it. */
function isFree(game: ReadonlyGame, player: Player, index: number): boolean {
  const node = game.nodes[index]
  if (node === undefined || node.owner !== null) return false
  return (node.charger ?? player) === player && attackOn(game, player, index).length === 0
}

/**
 * What a node gets: the energy that it produces, and what its player sends to it or over it. In
 * simulated games, leaving out the balls that only pass did not win more of them.
 */
function incomeOf(game: ReadonlyGame, player: Player, index: number): number {
  const incoming = game.balls.filter((ball) => ball.to === index && ball.player === player)
  return energyOf(incoming) + (game.nodes[index]?.production ?? 0)
}

/**
 * For each node of the player, over how many paths through own nodes it is from the front: the
 * nodes that have a target.
 */
function stepsToFront(
  game: ReadonlyGame,
  player: Player,
  targets: ReadonlyMap<number, number>,
): Map<number, number> {
  const steps = new Map([...targets.keys()].map((index) => [index, 0]))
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

/**
 * A node at the front sends to its target. One behind it sends over the nodes towards the front and
 * on to the target there, so that the front does not limit how much arrives. Empty if there is no
 * way.
 */
function routeOf(
  game: ReadonlyGame,
  from: number,
  targets: ReadonlyMap<number, number>,
  steps: ReadonlyMap<number, number>,
): number[] {
  const target = targets.get(from)
  if (target !== undefined) return [target]
  const next = towardsFront(game, from, steps)
  return next === null ? [] : [next, ...routeOf(game, next, targets, steps)]
}

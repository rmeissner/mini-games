// A game: its nodes and balls, the moves of the players, and who wins.

import { affectNode, explode } from './aftermath'
import {
  Ball,
  type BallStart,
  type Meeting,
  moveBalls,
  type ReadonlyBall,
  type UsedUp,
} from './ball'
import type { EnergyKind } from './energy-kind'
import {
  type Grid,
  type NodeType,
  type Path,
  type Player,
  type SpawnPoint,
  type Switch,
  WAVES,
  YOU,
} from './map'
import { EnergyNode, type ReadonlyNode } from './node'
import { ROUNDING } from './rounding'
import { type ReadonlyShield, SHIELD, Shield } from './shield'
import { STEP } from './step'
import { shortestWay } from './way'

/** Something that the board shows for a moment, and where it happened. */
export interface GameEvent extends Meeting {
  /** Balls met, energy exploded, or energy of a wave came back at the node `from`. */
  readonly what: 'meeting' | 'blast' | 'return'
}

/** A player who is still in the game, with their main node and the shield that it can cast. */
interface Contender {
  readonly player: Player
  readonly main: EnergyNode
  readonly shield: Shield
}

/** All that changes during a game, besides the nodes. */
interface GameState {
  balls: readonly Ball[]
  players: readonly Contender[]
  winner: Player | null
  /** Who the paths of the switch were last set for. */
  switchOwner: Player | null
  /** The neighbors of the switch that it has no open path to. */
  closed: readonly number[]
  /**
   * What all energy of waves is worth that came in or grew, without what was left of it when you
   * lost.
   */
  waveWorth: number
  /** The seconds that have passed but do not fill a step yet. */
  rest: number
}

export class Game {
  readonly paths: readonly Path[]
  /** Where waves can come in. Empty in a game against computers. */
  readonly spawns: readonly SpawnPoint[]
  /** The nodes for the game itself. Others get them from `nodes`, where they can only read. */
  private readonly grid: readonly EnergyNode[]
  private readonly switch: Switch | undefined
  private readonly random: () => number
  private readonly state: GameState

  /** Only a switch and waves need random numbers, from 0 to below 1. */
  constructor(map: Grid, random: () => number = Math.random) {
    const { nodes, paths, shield = SHIELD } = map
    this.paths = paths
    this.switch = map.switch
    this.spawns = map.spawns ?? []
    this.random = random
    this.grid = nodes.map((start, index) => new EnergyNode(start, index))
    const players = this.grid.flatMap((main) => {
      const { owner: player } = main
      return main.main && player !== null
        ? [{ player, main, shield: new Shield(player, main, shield) }]
        : []
    })
    this.state = {
      balls: [],
      players,
      winner: null,
      switchOwner: null,
      closed: [],
      waveWorth: 0,
      rest: 0,
    }
  }

  get nodes(): readonly ReadonlyNode[] {
    return this.grid
  }

  get balls(): readonly ReadonlyBall[] {
    return this.state.balls
  }

  /** One for each player who is still in the game, also while it is not cast. */
  get shields(): readonly ReadonlyShield[] {
    return this.state.players.map(({ shield }) => shield)
  }

  /** null while the game is running. */
  get winner(): Player | null {
    return this.state.winner
  }

  /**
   * What the energy of waves is worth that was destroyed so far: all that is not on the board
   * anymore.
   */
  get collected(): number {
    const destroyed = this.balls.reduce(
      (left, { player, worth }) => (player === WAVES ? left - worth : left),
      this.state.waveWorth,
    )
    // Adding fractions is not exact, so it may be just below 0.
    return Math.max(0, destroyed)
  }

  /** Whether two nodes are connected, and the path is not closed. */
  hasPath(from: number, to: number): boolean {
    const { closed } = this.state
    if (from === this.switch?.node && closed.includes(to)) return false
    if (to === this.switch?.node && closed.includes(from)) return false
    return this.paths.some(([a, b]) => (a === from && b === to) || (a === to && b === from))
  }

  /** The part of a route from a node that is before the first closed path. */
  openPart(from: number, route: readonly number[]): readonly number[] {
    const end = route.findIndex((to, index) => !this.hasPath(route[index - 1] ?? from, to))
    return end < 0 ? route : route.slice(0, end)
  }

  /**
   * Whether a node can be linked to another one: its type links, and the other one has the same
   * owner, is next to it, and does not link itself, so that there are no chains or circles.
   */
  canLink(from: number, to: number): boolean {
    const node = this.grid[from]
    const target = this.grid[to]
    if (!node?.type.link || !target || target.type.link) return false
    return target.owner === node.owner && this.hasPath(from, to)
  }

  /**
   * Whether the player can cast their shield on a node: one of theirs, or one next to it. A node
   * can have only one shield, as two would keep out everybody.
   */
  canShield(player: Player, index: number): boolean {
    const shield = this.shieldOf(player)
    if (!shield?.isReady || this.shields.some(({ node }) => node === index)) return false
    return this.grid.some(
      (node) => node.owner === player && (node.index === index || this.hasPath(node.index, index)),
    )
  }

  /**
   * Lets a node of the player send along a route, see `EnergyNode.route`, or stop with an empty one.
   * A move that is not allowed is ignored.
   */
  setRoute(player: Player, from: number, route: readonly number[]): void {
    if (this.canFollow(from, route)) this.usableNode(player, from)?.sendTo(route)
  }

  /**
   * Lets a node of the player send all its energy as one ball along a route. It then sends nothing
   * until a new route is set, so that it can collect again. A move that is not allowed is ignored.
   */
  discharge(player: Player, from: number, route: readonly number[]): void {
    if (!this.canFollow(from, route)) return
    const ball = this.usableNode(player, from)?.discharge(route)
    if (ball) this.state.balls = [...this.state.balls, ball]
  }

  /**
   * Links a node of the player to another one of theirs next to it, which makes that one stronger,
   * or ends the link with null. A move that is not allowed is ignored.
   */
  setLink(player: Player, from: number, to: number | null): void {
    const node = this.usableNode(player, from)
    if (node && (to === null || this.canLink(from, to))) node.linkTo(to)
  }

  /**
   * Uses up energy of a node of the player to raise its level. The choice is what it becomes,
   * see `EnergyNode.upgrade`. A move that is not allowed is ignored.
   */
  upgrade(player: Player, index: number, choice?: NodeType): void {
    this.usableNode(player, index)?.upgrade(choice)
  }

  /**
   * Casts the shield of the player on a node. For a short time, only their energy gets in, no matter
   * whose node it is, and everything may leave. A move that is not allowed is ignored.
   */
  castShield(player: Player, index: number): void {
    if (this.winner === null && this.canShield(player, index)) this.shieldOf(player)?.cast(index)
  }

  /**
   * Lets a ball of a wave come in at a spawn point, given by its index. It heads for your main node
   * on a shortest way.
   */
  spawn(index: number, energy: number, speed?: number, kind?: EnergyKind): void {
    const to = this.spawns[index]?.node
    if (to === undefined || this.winner !== null) return
    const from = this.grid.length + index
    this.addWaveBall({ from, to, onward: this.wayToMain(to), energy, speed, kind })
  }

  /** Moves the game forward by the given time, and returns what happened in that time. */
  advance(seconds: number): readonly GameEvent[] {
    const { state } = this
    const events: GameEvent[] = []
    if (state.winner !== null) return events
    state.rest += seconds
    while (state.winner === null && state.rest > STEP - ROUNDING) {
      state.rest -= STEP
      events.push(...this.step())
    }
    return events
  }

  /**
   * Whether the route is one for balls from the node: each of its nodes has a path to the one
   * before, and no node comes up twice. It does not matter whose they are, as that can change until
   * a ball gets there, see `passed`.
   */
  private canFollow(from: number, route: readonly number[]): boolean {
    if (new Set([from, ...route]).size <= route.length) return false
    return route.every((to, index) => this.hasPath(route[index - 1] ?? from, to))
  }

  private addWaveBall(start: Omit<BallStart, 'player'>): void {
    const ball = new Ball({ ...start, player: WAVES })
    this.state.balls = [...this.state.balls, ball]
    this.state.waveWorth += ball.worth
  }

  /** A shortest way to your main node, without the node itself. */
  private wayToMain(from: number): readonly number[] {
    const main = this.state.players.find(({ player }) => player === YOU)?.main
    return main ? shortestWay(this.paths, from, main.index, this.random) : []
  }

  /** The node, if the player can make a move with it now. */
  private usableNode(player: Player, index: number): EnergyNode | undefined {
    const node = this.grid[index]
    return this.winner === null && node?.owner === player ? node : undefined
  }

  private shieldOf(player: Player): Shield | undefined {
    return this.state.players.find((contender) => contender.player === player)?.shield
  }

  private step(): readonly GameEvent[] {
    this.applyLinks()
    for (const node of this.grid) node.produce(STEP)
    const sent = this.grid.map((node) => node.nextBall()).filter((ball) => ball !== null)
    for (const node of this.grid) node.suffer()
    const { balls, meetings, usedUp } = moveBalls([...this.state.balls, ...sent], STEP)
    // Only energy of waves grows.
    for (const { growth, kind } of balls) this.state.waveWorth += growth * kind.worth * STEP
    const onPaths: Ball[] = []
    const arrived: Ball[] = []
    for (const ball of balls) {
      // Also if it only wanted to pass.
      if (ball.hasArrived && this.state.players.some(({ shield }) => shield.stops(ball))) {
        usedUp.push({ ball, at: ball })
        continue
      }
      const next = ball.hasArrived ? this.passed(ball) : ball
      if (next) onPaths.push(next)
      else arrived.push(ball)
    }
    // First what belongs to players, which can still help against a wave.
    this.deliver(arrived.filter(({ player }) => player !== WAVES))
    const waves = arrived.filter(({ player }) => player === WAVES)
    const flyOn = waves.map((ball) => this.strike(ball, usedUp)).filter((ball) => ball !== null)
    this.state.balls = [...onPaths, ...flyOn]
    const events = meetings.map((at): GameEvent => ({ ...at, what: 'meeting' }))
    for (const gone of usedUp) events.push(...this.settle(gone))
    for (const { shield } of this.state.players) shield.step()
    this.turnSwitch()
    this.judge()
    return events
  }

  /**
   * The ball on its next path, if it passes the node that it has reached, which only a node of its
   * player lets it do, and only over an open path. null if it arrives there, and the rest of its
   * route is then dropped.
   */
  private passed(ball: Ball): Ball | null {
    if (this.grid[ball.to]?.owner !== ball.player) return null
    const next = ball.passOn()
    return next && this.hasPath(next.from, next.to) ? next : null
  }

  /**
   * Opens all paths of the switch when it gets neutral, and closes all but one on each side when it
   * is captured. Nodes send only as far as the paths are open. Balls that are on a closed path
   * already still arrive.
   */
  private turnSwitch(): void {
    const { state } = this
    if (this.switch === undefined) return
    const owner = this.grid[this.switch.node]?.owner ?? null
    if (owner === state.switchOwner) return
    state.switchOwner = owner
    state.closed = owner === null ? [] : this.switch.sides.flatMap((side) => this.allButOne(side))
    for (const node of this.grid) node.sendTo(this.openPart(node.index, node.route))
  }

  private allButOne(nodes: readonly number[]): readonly number[] {
    const kept = Math.floor(this.random() * nodes.length)
    return nodes.filter((_, index) => index !== kept)
  }

  /**
   * Tells each node how strong its links make it, as a node does not know the others. A link adds
   * as much as its level is above 1, times its boost, so several of them add up instead of multiplying.
   * The link of a jammed node stays, but adds nothing.
   */
  private applyLinks(): void {
    const strengths = this.grid.map(() => 1)
    for (const node of this.grid) {
      const { linkedTo } = node
      if (linkedTo === null) continue
      // The other node may be lost, or link itself by now.
      if (!this.canLink(node.index, linkedTo)) node.linkTo(null)
      else if (!node.isJammed)
        strengths[linkedTo] = (strengths[linkedTo] ?? 1) + (node.level - 1) * node.type.linkBoost
    }
    this.grid.forEach((node, index) => {
      node.strengthen(strengths[index] ?? 1)
    })
  }

  /** Hands the energy of arrived balls to their nodes. */
  private deliver(arrived: readonly Ball[]): void {
    for (const node of this.grid) {
      // Each ball on its own, as a shield stops many weak balls, but not a strong one.
      const energies = arrived
        .filter((ball) => ball.to === node.index)
        .map((ball) => ({ player: node.ownerOf(ball), energy: ball.energy }))
      const attack = surplus(energies)
      if (attack !== null) node.receive(attack.player, attack.energy)
    }
  }

  /**
   * Hands a ball of a wave to the node that it has reached. What is left of it flies on, or null if
   * that is nothing, or if this was your main node. Adds it to the others if it is used up.
   */
  private strike(ball: Ball, usedUp: UsedUp[]): Ball | null {
    const node = this.grid[ball.to]
    if (!node) return null
    const owner = node.ownerOf(ball)
    if (owner !== WAVES) {
      node.receive(owner, ball.energy)
      return null
    }
    const rest = node.withstand(ball.energy, ball.kind)
    if (rest === 0) {
      // A neutral node with your energy has nothing else to lose.
      if (node.owner !== null) affectNode(node, ball.kind)
      usedUp.push({ ball, at: ball })
      return null
    }
    const next = ball.passOn(rest)
    // It came through, so it was not destroyed.
    if (!next) this.state.waveWorth -= rest * ball.kind.worth
    return next
  }

  /** Lets happen what comes after a ball is used up, apart from what it did to who used it up. */
  private settle({ ball, at }: UsedUp): readonly GameEvent[] {
    const { state } = this
    const { aftermath } = ball.kind
    if (aftermath === 'blast') {
      const nodes = this.grid.filter(({ index }) =>
        this.shields.every(({ node }) => node !== index),
      )
      state.balls = explode(at, [...this.grid, ...this.spawns], nodes, state.balls)
      return [{ what: 'blast', from: at.from, to: at.to, progress: at.progress }]
    }
    return aftermath === 'respawn' ? this.comeBack(ball.charge) : []
  }

  /** Lets ordinary energy of a wave start at a random neutral node. Without one, it is gone. */
  private comeBack(energy: number): readonly GameEvent[] {
    const neutral = this.grid.filter(({ owner }) => owner === null)
    const from = neutral[Math.floor(this.random() * neutral.length)]?.index
    if (from === undefined) return []
    const [to, ...onward] = this.wayToMain(from)
    if (to === undefined) return []
    this.addWaveBall({ from, to, onward, energy })
    return [{ what: 'return', from, to, progress: 0 }]
  }

  /**
   * A player is out once their main node is not theirs anymore. The last one left wins. But without
   * you, the game is over at once, and one of the others counts as the winner. If the last ones fell
   * at the same moment, you win. Against waves, you play alone until you are out, and then they win.
   */
  private judge(): void {
    const { state } = this
    const left = state.players.filter(({ player, main }) => main.owner === player)
    const out = state.players.filter((contender) => !left.includes(contender))
    state.players = left
    const againstWaves = this.spawns.length > 0
    const isOver = left.length < (againstWaves ? 1 : 2)
    if (isOver || !left.some(({ player }) => player === YOU)) {
      state.winner = left[0]?.player ?? (againstWaves ? WAVES : YOU)
      return
    }
    for (const { player } of out) {
      for (const node of this.grid) node.release(player)
      state.balls = state.balls.filter((ball) => ball.player !== player)
    }
  }
}

/** A game for those who only read it, e.g. the view. Only the session makes moves. */
export type ReadonlyGame = Omit<
  Game,
  'setRoute' | 'setLink' | 'discharge' | 'upgrade' | 'castShield' | 'spawn' | 'advance'
>

/** Energy that arrives at a node, and whose it is. */
interface Arrival {
  readonly player: Player
  readonly energy: number
}

/**
 * What arrives at a node together first cancels each other out, so that the order does not matter.
 * Returns what the strongest player has left, or null if that is nothing.
 */
function surplus(arrivals: readonly Arrival[]): Arrival | null {
  const totals = new Map<Player, number>()
  for (const { player, energy } of arrivals) totals.set(player, (totals.get(player) ?? 0) + energy)
  const [strongest, ...others] = [...totals].sort(([, a], [, b]) => b - a)
  if (strongest === undefined) return null
  const [player, total] = strongest
  const energy = others.reduce((left, [, other]) => left - other, total)
  return energy > ROUNDING ? { player, energy } : null
}

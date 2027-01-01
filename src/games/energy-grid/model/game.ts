// A game: its nodes and balls, the moves of the players, and who wins.

import { type Ball, type Meeting, moveBalls, type ReadonlyBall } from './ball'
import { type Level, type NodeType, type Path, type Player, YOU } from './level'
import { EnergyNode, type ReadonlyNode } from './node'
import { ROUNDING } from './rounding'
import { STEP } from './step'

/** A player who is still in the game, with their main node. */
interface Contender {
  readonly player: Player
  readonly main: EnergyNode
}

/** All that changes during a game, besides the nodes. */
interface GameState {
  balls: readonly Ball[]
  players: readonly Contender[]
  winner: Player | null
  /** The seconds that have passed but do not fill a step yet. */
  rest: number
}

export class Game {
  readonly paths: readonly Path[]
  /** The nodes for the game itself. Others get them from `nodes`, where they can only read. */
  private readonly grid: readonly EnergyNode[]
  private readonly state: GameState

  constructor(level: Level) {
    this.paths = level.paths
    this.grid = level.nodes.map((start, index) => new EnergyNode(start, index))
    const players = this.grid.flatMap((main) =>
      main.main && main.owner !== null ? [{ player: main.owner, main }] : [],
    )
    this.state = { balls: [], players, winner: null, rest: 0 }
  }

  get nodes(): readonly ReadonlyNode[] {
    return this.grid
  }

  get balls(): readonly ReadonlyBall[] {
    return this.state.balls
  }

  /** null while the game is running. */
  get winner(): Player | null {
    return this.state.winner
  }

  hasPath(from: number, to: number): boolean {
    return this.paths.some(([a, b]) => (a === from && b === to) || (a === to && b === from))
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
   * Lets a node of the player send along the path to another node, or stop with null. A move that
   * is not allowed is ignored.
   */
  setFlow(player: Player, from: number, to: number | null): void {
    if (to !== null && !this.hasPath(from, to)) return
    this.usableNode(player, from)?.sendTo(to)
  }

  /**
   * Lets a node of the player send all its energy as one ball to another node. It then sends
   * nothing until a new flow is set, so that it can collect again. A move that is not allowed is
   * ignored.
   */
  discharge(player: Player, from: number, to: number): void {
    if (!this.hasPath(from, to)) return
    const ball = this.usableNode(player, from)?.discharge(to)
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
   * Uses up energy of a full node of the player to raise its level. The choice is what it becomes,
   * see `EnergyNode.upgrade`. A move that is not allowed is ignored.
   */
  upgrade(player: Player, index: number, choice?: NodeType): void {
    this.usableNode(player, index)?.upgrade(choice)
  }

  /** Moves the game forward by the given time, and returns where balls met in that time. */
  advance(seconds: number): readonly Meeting[] {
    const { state } = this
    const meetings: Meeting[] = []
    if (state.winner !== null) return meetings
    state.rest += seconds
    while (state.winner === null && state.rest > STEP - ROUNDING) {
      state.rest -= STEP
      meetings.push(...this.step())
    }
    return meetings
  }

  /** The node, if the player can make a move with it now. */
  private usableNode(player: Player, index: number): EnergyNode | undefined {
    const node = this.grid[index]
    return this.winner === null && node?.owner === player ? node : undefined
  }

  private step(): readonly Meeting[] {
    this.applyLinks()
    for (const node of this.grid) node.produce(STEP)
    const sent = this.grid.map((node) => node.nextBall()).filter((ball) => ball !== null)
    const { balls, meetings } = moveBalls([...this.state.balls, ...sent], STEP)
    this.state.balls = balls.filter((ball) => !ball.hasArrived)
    this.deliver(balls.filter((ball) => ball.hasArrived))
    this.judge()
    return meetings
  }

  /**
   * Tells each node how strong its links make it, as a node does not know the others. A link adds
   * as much as its level is above 1, so several of them add up instead of multiplying.
   */
  private applyLinks(): void {
    const strengths = this.grid.map(() => 1)
    for (const node of this.grid) {
      const { linkedTo } = node
      if (linkedTo === null) continue
      // The other node may be lost, or link itself by now.
      if (this.canLink(node.index, linkedTo))
        strengths[linkedTo] = (strengths[linkedTo] ?? 1) + node.level - 1
      else node.linkTo(null)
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

  /** A player is out once their main node is not theirs anymore. The last one left wins. */
  private judge(): void {
    const { state } = this
    state.players = state.players.filter(({ player, main }) => main.owner === player)
    // If the last ones fell at the same moment, you win.
    if (state.players.length < 2) state.winner = state.players[0]?.player ?? YOU
  }
}

/** A game for those who only read it, e.g. the view. Only the session makes moves. */
export type ReadonlyGame = Omit<Game, 'setFlow' | 'setLink' | 'discharge' | 'upgrade' | 'advance'>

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

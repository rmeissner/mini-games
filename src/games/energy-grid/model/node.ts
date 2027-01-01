// What a node holds, and what happens when it produces or receives energy. A node does not
// know where energy comes from.

import type { LevelNode, Player } from './level'
import { ROUNDING } from './rounding'

/** All that changes during a game. Plain data, so it is easy to store. */
interface NodeState {
  owner: Player | null
  energy: number
  charger: Player | null
}

export class EnergyNode implements LevelNode {
  readonly column: number
  readonly row: number
  readonly main: boolean
  readonly capacity: number
  readonly production: number
  private readonly state: NodeState

  constructor(start: LevelNode) {
    this.column = start.column
    this.row = start.row
    this.main = start.main
    this.capacity = start.capacity
    this.production = start.production
    this.state = { owner: start.owner, energy: start.energy, charger: null }
  }

  get owner(): Player | null {
    return this.state.owner
  }

  get energy(): number {
    return this.state.energy
  }

  /** Whose energy a neutral node holds. null if it is empty or owned. */
  get charger(): Player | null {
    return this.state.charger
  }

  /** Lets an owned node produce for the given time. Neutral nodes produce nothing. */
  produce(seconds: number): void {
    if (this.owner !== null) this.fill(this.production * seconds)
  }

  /**
   * Energy of a player arrives at the node. It adds to energy of the same player, and cancels out
   * energy of others first. An owned node becomes neutral only if more arrives than it holds. A
   * neutral node that gets full belongs to the player who filled it.
   */
  receive(player: Player, amount: number): void {
    const { state } = this
    if (state.owner === player) {
      this.fill(amount)
      return
    }
    const rest = state.charger === player ? amount : this.cancel(amount)
    if (rest === 0) return
    state.owner = null
    state.charger = player
    this.fill(rest)
    if (state.energy === this.capacity) {
      state.owner = player
      state.charger = null
    }
  }

  /** Adds energy up to the capacity. What does not fit is lost. */
  private fill(amount: number): void {
    const energy = this.energy + amount
    this.state.energy = energy > this.capacity - ROUNDING ? this.capacity : energy
  }

  /** Uses up stored energy against arriving energy, and returns what is left of the arriving one. */
  private cancel(amount: number): number {
    const { state } = this
    const rest = amount - state.energy
    if (rest > ROUNDING) {
      state.energy = 0
      return rest
    }
    state.energy = rest < -ROUNDING ? -rest : 0
    if (state.energy === 0) state.charger = null
    return 0
  }
}

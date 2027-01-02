// The shield that a player can cast on a node once their main node is strong enough. It belongs to
// the player and not to the node, so it stays when the node changes its owner. Not to be confused
// with the type of a node that is called shield.

import type { ReadonlyBall } from './ball'
import type { Player, ShieldType } from './map'
import type { ReadonlyNode } from './node'
import { STEP } from './step'

export const SHIELD: ShieldType = { level: 5, lasts: 5, every: 60 }

/** All that changes during a game. Plain data, so it is easy to store. */
interface ShieldState {
  /** The node that it was cast on last. */
  node: number | null
  /** The steps since then. Counted in whole steps, as adding seconds is not exact. */
  age: number
}

export class Shield {
  readonly player: Player
  readonly type: ShieldType
  private readonly main: ReadonlyNode
  private readonly state: ShieldState = { node: null, age: 0 }

  constructor(player: Player, main: ReadonlyNode, type: ShieldType) {
    this.player = player
    this.type = type
    this.main = main
  }

  /** The node that it protects now, or null. */
  get node(): number | null {
    return this.left > 0 ? this.state.node : null
  }

  /** The seconds that it still protects the node. */
  get left(): number {
    return this.secondsUntil(this.type.lasts)
  }

  /** The seconds until it can be cast again. */
  get wait(): number {
    return this.secondsUntil(this.type.every)
  }

  /** Whether the main node is strong enough for it. */
  get isUnlocked(): boolean {
    return this.main.level >= this.type.level
  }

  get isReady(): boolean {
    return this.isUnlocked && this.wait === 0
  }

  cast(node: number): void {
    this.state.node = node
    this.state.age = 0
  }

  /** Lets one step pass. */
  step(): void {
    this.state.age += 1
  }

  /**
   * Whether a ball that has reached its node is stopped. Only those of its player get in, and energy
   * that ignores shields.
   */
  stops({ player, to, kind }: Pick<ReadonlyBall, 'player' | 'to' | 'kind'>): boolean {
    return to === this.node && player !== this.player && !kind.ignoresShields
  }

  private secondsUntil(seconds: number): number {
    const steps = Math.round(seconds / STEP) - this.state.age
    return this.state.node === null ? 0 : Math.max(0, steps) * STEP
  }
}

/** A shield for those who only read it. Only the game casts it. */
export type ReadonlyShield = Omit<Shield, 'cast' | 'step'>

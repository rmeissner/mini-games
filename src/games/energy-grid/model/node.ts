// What a node holds, and what happens when it produces, sends or receives energy. A node does not
// know where energy comes from.

import { BALL_SPEED, Ball, type BallStart } from './ball'
import { type EnergyKind, ORDINARY } from './energy-kind'
import type { MapNode, NodeType, Player } from './map'
import { ROUNDING } from './rounding'
import { STEP } from './step'

/** A node that sends gives off a ball at most once in this many steps. */
const SEND_STEPS = 30

/**
 * Up to this level, each level of armor takes a share off the damage that is left. What the node
 * holds off then grows by a factor, which no wave could beat in the end. So above it, each level
 * only adds as much as the last one did.
 */
const LAST_FULL_LEVEL = 5

/**
 * How much of a level each one above that counts for the main node. Otherwise it is best to only
 * upgrade this node. Nodes of the arena do not get that far.
 */
const MAIN_BEYOND = 0.25

/** A node with a type that was chosen keeps it, so it does not fall below this level. */
const LOWEST_CHOSEN = 2

/** All that changes during a game. Plain data, so it is easy to store. */
interface NodeState {
  type: NodeType
  owner: Player | null
  energy: number
  charger: Player | null
  /** Neutral nodes are always at level 1. */
  level: number
  /** The nodes that its balls visit, one after another, without itself. Empty if it does not send. */
  route: readonly number[]
  linkedTo: number | null
  /** How many times as strong the links of others make it. */
  strength: number
  /** The steps until it can send the next ball. */
  wait: number
  /** The share of its capacity that it loses per second while it is infected. */
  poison: number
  /** The steps for which it is still infected or jammed. */
  poisonSteps: number
  jamSteps: number
}

export class EnergyNode implements MapNode {
  /** Its place in the list of nodes. */
  readonly index: number
  readonly column: number
  readonly row: number
  readonly main: boolean
  /** The type at the start, which it gets back when it is lost. */
  private readonly basicType: NodeType
  private readonly state: NodeState

  constructor(start: MapNode, index: number) {
    this.index = index
    this.column = start.column
    this.row = start.row
    this.main = start.main
    this.basicType = start.type
    this.state = {
      type: start.type,
      owner: start.owner,
      energy: start.energy,
      charger: null,
      level: 1,
      route: [],
      linkedTo: null,
      strength: 1,
      wait: 0,
      poison: 0,
      poisonSteps: 0,
      jamSteps: 0,
    }
  }

  get type(): NodeType {
    return this.state.type
  }

  get level(): number {
    return this.state.level
  }

  /** Its level, as far as it counts for capacity, armor and output. */
  private get power(): number {
    const beyond = this.level - LAST_FULL_LEVEL
    return this.main && beyond > 0 ? LAST_FULL_LEVEL + beyond * MAIN_BEYOND : this.level
  }

  get capacity(): number {
    return this.type.capacity * this.power * this.state.strength
  }

  get production(): number {
    return this.type.production * this.output
  }

  /** The share of the energy of an ordinary attack that the node loses. The rest is held off. */
  get damage(): number {
    return this.damageBy(ORDINARY)
  }

  private damageBy({ ignoresArmor, ignoresShields }: EnergyKind): number {
    const armored = ignoresArmor ? 1 : this.protection
    const shielded = this.type.shield && !ignoresShields ? this.shieldLevel : 1
    return 1 / (armored * shielded * this.state.strength)
  }

  /** The level that counts for its shield, if its type has one. */
  private get shieldLevel(): number {
    return this.level + this.type.shieldBonus
  }

  /** How many times its own amount the energy of the node holds off because of its armor. */
  private get protection(): number {
    const factor = 1 / (1 - this.type.armor)
    const full = Math.min(this.power, LAST_FULL_LEVEL)
    const last = factor ** (full - 1)
    return last + (this.power - full) * (last - last / factor)
  }

  get owner(): Player | null {
    return this.state.owner
  }

  get energy(): number {
    return this.state.energy
  }

  /** Whether more energy would be lost. */
  get isFull(): boolean {
    return this.energy === this.capacity
  }

  /** Whose energy a neutral node holds. null if it is empty or owned. */
  get charger(): Player | null {
    return this.state.charger
  }

  /** The indexes of the nodes that its balls visit, one after another. Empty if it does not send. */
  get route(): readonly number[] {
    return this.state.route
  }

  /** The index of the node that it sends to, the first one of its route, or null. */
  get flow(): number | null {
    return this.state.route[0] ?? null
  }

  /** The index of the node that it makes stronger, or null. */
  get linkedTo(): number | null {
    return this.state.linkedTo
  }

  /** Whether it loses energy over time. */
  get isInfected(): boolean {
    return this.state.poisonSteps > 0
  }

  /** Whether it is out of order: it does not produce, send or discharge, and its link is useless. */
  get isJammed(): boolean {
    return this.state.jamSteps > 0
  }

  /** Whether it can discharge, which needs at least the energy of an ordinary ball. */
  get canDischarge(): boolean {
    return !this.isJammed && this.energy > this.ballEnergy - ROUNDING
  }

  /** Whether it can be upgraded, which needs an owned node with the energy for it. */
  get canUpgrade(): boolean {
    if (this.owner === null || this.level === this.type.maxLevel) return false
    return this.energy > this.costOfUpgrade - ROUNDING
  }

  private get costOfUpgrade(): number {
    return this.capacity * this.type.upgradeCost
  }

  /** The energy of an ordinary ball: what it can send in the time between two balls. */
  get ballEnergy(): number {
    return this.type.sending * this.output * SEND_STEPS * STEP
  }

  /** How much more it produces and sends than at level 1 without links, as a factor. */
  private get output(): number {
    return (1 + this.type.boost * (this.power - 1)) * this.state.strength
  }

  /** Lets an owned node produce for the given time. Neutral and jammed nodes produce nothing. */
  produce(seconds: number): void {
    if (this.owner !== null && !this.isJammed) this.fill(this.production * seconds)
  }

  /** Lets the node send along the route, or stop with an empty one. */
  sendTo(route: readonly number[]): void {
    this.state.route = route
  }

  /** Links it to the node with this index, or ends the link with null. */
  linkTo(to: number | null): void {
    this.state.linkedTo = to
  }

  /** Sets how many times as strong its links make it. Energy that does not fit anymore is lost. */
  strengthen(strength: number): void {
    this.state.strength = strength
    this.state.energy = Math.min(this.energy, this.capacity)
  }

  /**
   * The ball that a sending node gives off in this step, or null if it has to wait or has too
   * little energy. Called once per step, as this also counts down the wait.
   */
  nextBall(): Ball | null {
    const { state } = this
    state.wait = Math.max(0, state.wait - 1)
    const [to, ...onward] = state.route
    if (state.owner === null || to === undefined || state.wait > 0 || this.isJammed) return null
    const energy = this.ballEnergy
    if (!this.take(energy)) return null
    state.wait = SEND_STEPS
    const speed = BALL_SPEED * this.type.ballSpeed
    return new Ball({ player: state.owner, from: this.index, to, onward, energy, speed })
  }

  /**
   * All the energy of the node as one ball that follows the route, or null if the route is empty or
   * the node has too little. The node then stops sending, so that it can collect again.
   */
  discharge(route: readonly number[]): Ball | null {
    const { state } = this
    const [to, ...onward] = route
    if (state.owner === null || to === undefined || !this.canDischarge) return null
    const speed = BALL_SPEED * this.type.dischargeSpeed
    const { owner, energy } = state
    const ball = new Ball({ player: owner, from: this.index, to, onward, energy, speed })
    state.energy = 0
    state.route = []
    return ball
  }

  /**
   * Uses up energy to raise the level, if it can be upgraded. The route stays. If its type has
   * choices, it becomes the chosen one, or else the first. Any other choice is not allowed.
   */
  upgrade(choice?: NodeType): void {
    const { choices } = this.type
    if (!this.canUpgrade || (choice && !choices.includes(choice))) return
    this.state.energy = Math.max(0, this.energy - this.costOfUpgrade)
    this.state.level += 1
    this.state.type = choice ?? choices[0] ?? this.type
  }

  /**
   * Whose energy a ball is when it arrives. A shield divides the energy of others by its level, and
   * makes balls its own that would have no more than 1 left. An ordinary ball has the charge of the
   * level of its node, so this stops streams of nodes up to the level of the shield.
   */
  ownerOf(ball: Pick<BallStart, 'player' | 'energy' | 'kind'>): Player {
    const { player, energy, kind = ORDINARY } = ball
    const { owner } = this
    const hasShield = this.type.shield && !kind.ignoresShields
    const isBlocked = hasShield && energy < this.shieldLevel + ROUNDING
    return isBlocked && owner !== null ? owner : player
  }

  /**
   * Energy of a player arrives at the node. It adds to energy of the same player, and cancels out
   * energy of others first, where an upgraded node loses less than arrives. An owned node becomes
   * neutral only if the attack is more than it can take, and then stops sending, has no links and is
   * back at level 1 and its first type. A neutral node that gets full belongs to the player who filled it,
   * but keeps only a share of its energy, so that it cannot capture the next one right away.
   */
  receive(player: Player, amount: number): void {
    const { state } = this
    if (state.owner === player) {
      this.fill(amount)
      return
    }
    const rest = state.charger === player ? amount : this.cancel(amount)
    if (rest === 0) return
    // Before it is filled, as its capacity depends on this.
    this.reset()
    state.charger = player
    this.fill(rest)
    if (this.isFull) {
      state.owner = player
      state.charger = null
      state.energy = this.capacity * this.type.kept
    }
  }

  /**
   * Energy of a wave arrives at the node. It is used up like an attack, but is not stored. Returns
   * what is left of it, which flies on. If an owned node cannot take it, it is neutral and empty.
   * Waves only attack players, so the energy of a neutral node counts only if it is a player's.
   */
  withstand(amount: number, kind: EnergyKind): number {
    if (this.owner === null && this.charger === null) return amount
    const rest = this.cancel(amount, kind)
    if (rest > 0) {
      this.reset()
      this.state.charger = null
    }
    return rest
  }

  /**
   * Lets it lose this share of its capacity per second for a time, which starts over if it is
   * infected already. It can lose all its energy, but stays with its owner.
   */
  infect(share: number, seconds: number): void {
    this.state.poison = share
    this.state.poisonSteps = Math.round(seconds / STEP)
  }

  jam(seconds: number): void {
    this.state.jamSteps = Math.round(seconds / STEP)
  }

  /** Takes a level away, but not its type. Energy that does not fit anymore is lost. */
  loseLevel(): void {
    const { state } = this
    if (state.level > LOWEST_CHOSEN) state.level -= 1
    state.energy = Math.min(this.energy, this.capacity)
  }

  loseShare(share: number): void {
    this.state.energy *= 1 - share
  }

  /** Lets one step pass for what it suffers from. */
  suffer(): void {
    const { state } = this
    if (state.poisonSteps > 0) {
      state.energy = Math.max(0, this.energy - this.capacity * state.poison * STEP)
      state.poisonSteps -= 1
    }
    state.jamSteps = Math.max(0, state.jamSteps - 1)
  }

  /**
   * Makes the node neutral if it belongs to a player who is out of the game. Its energy is then
   * nobody's, also that of the player in a neutral node. What does not fit at level 1 is lost.
   */
  release(player: Player): void {
    const { state } = this
    if (state.owner === player) this.reset()
    else if (state.charger !== player) return
    state.charger = null
    state.energy = Math.min(this.energy, this.capacity)
  }

  /** Makes the node neutral, as it was at the start, but leaves its energy as it is. */
  private reset(): void {
    const { state } = this
    state.owner = null
    state.route = []
    state.linkedTo = null
    state.level = 1
    state.strength = 1
    state.type = this.basicType
    state.poisonSteps = 0
    state.jamSteps = 0
  }

  /** Takes energy out to send it away. false, and nothing happens, if the node has too little. */
  private take(amount: number): boolean {
    const rest = this.energy - amount
    if (rest < -ROUNDING) return false
    this.state.energy = rest > ROUNDING ? rest : 0
    return true
  }

  /** Adds energy up to the capacity. What does not fit is lost. */
  private fill(amount: number): void {
    const energy = this.energy + amount
    this.state.energy = energy > this.capacity - ROUNDING ? this.capacity : energy
  }

  /** Uses up stored energy against arriving energy, and returns what is left of the arriving one. */
  private cancel(amount: number, kind: EnergyKind = ORDINARY): number {
    const { state } = this
    const damage = this.damageBy(kind)
    // The stored energy holds off more than its own amount if the node has armor.
    const rest = amount - state.energy / damage
    if (rest > ROUNDING) {
      state.energy = 0
      return rest
    }
    state.energy = rest < -ROUNDING ? -rest * damage : 0
    if (state.energy === 0) state.charger = null
    return 0
  }
}

/** A node for those who only read it. Only the game changes its nodes. */
export type ReadonlyNode = Omit<
  EnergyNode,
  | 'produce'
  | 'sendTo'
  | 'linkTo'
  | 'strengthen'
  | 'nextBall'
  | 'discharge'
  | 'upgrade'
  | 'receive'
  | 'withstand'
  | 'infect'
  | 'jam'
  | 'loseLevel'
  | 'loseShare'
  | 'suffer'
  | 'release'
>

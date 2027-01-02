// The balls of energy on the paths: how they move, and how they cancel each other out.

import { affectBall } from './aftermath'
import { type EnergyKind, ORDINARY } from './energy-kind'
import type { Player } from './map'
import { ROUNDING } from './rounding'

/** In paths per second. */
export const BALL_SPEED = 1 / 5

/** What a ball is when it starts. */
export interface BallStart {
  readonly player: Player
  /**
   * The nodes at the ends of its path, by their index. A ball that comes in from a spawn point
   * starts at the number of nodes plus the index of that point.
   */
  readonly from: number
  readonly to: number
  /** The nodes after `to` that it heads for, one after another. */
  readonly onward?: readonly number[]
  readonly energy: number
  /** Ordinary energy by default. */
  readonly kind?: EnergyKind
  /** The energy that it had on its first path. By default, this is its first path. */
  readonly charge?: number
  /** The energy that it loses per second because it is infected. */
  readonly poison?: number
  /** In paths per second. */
  readonly speed?: number
  /** How far it has come, from 0 at the start to 1 at the end. */
  readonly progress?: number
}

/** All that changes on the way. Plain data, so it is easy to store. */
interface BallState {
  energy: number
  progress: number
  poison: number
}

export class Ball implements BallStart {
  readonly player: Player
  readonly from: number
  readonly to: number
  readonly speed: number
  readonly kind: EnergyKind
  readonly charge: number
  readonly onward: readonly number[]
  private readonly state: BallState

  constructor(start: BallStart) {
    const { player, from, to, onward = [], energy, speed = BALL_SPEED, progress = 0 } = start
    const { kind = ORDINARY, charge = energy, poison = 0 } = start
    this.player = player
    this.from = from
    this.to = to
    this.speed = speed
    this.kind = kind
    this.charge = charge
    this.onward = onward
    this.state = { energy, progress, poison }
  }

  get energy(): number {
    return this.state.energy
  }

  get progress(): number {
    return this.state.progress
  }

  get poison(): number {
    return this.state.poison
  }

  /** What its energy counts as once it is destroyed. */
  get worth(): number {
    return this.energy * this.kind.worth
  }

  get hasArrived(): boolean {
    return this.progress >= 1 - ROUNDING
  }

  /** The energy that it gains per second. */
  get growth(): number {
    return this.charge * this.kind.growth
  }

  move(seconds: number): void {
    this.state.progress += this.speed * seconds
    this.state.energy += this.growth * seconds
    this.weaken(this.poison * seconds)
  }

  /** Lets it lose this share of its energy per second until it is gone. Only the first time counts. */
  infect(share: number): void {
    if (this.poison === 0) this.state.poison = this.energy * share
  }

  /**
   * The ball on the next path of its route, with the same speed and by default the same energy, or
   * null if its route ends here.
   */
  passOn(energy: number = this.energy): Ball | null {
    const [to, ...onward] = this.onward
    if (to === undefined) return null
    const { player, speed, kind, charge, poison } = this
    // It starts at 0, not with the rest of the last step: further on, it could already be behind a
    // ball of another player that is about to arrive here, and the two would miss each other.
    return new Ball({
      player,
      from: this.to,
      to,
      onward,
      energy,
      speed,
      kind,
      charge,
      poison,
    })
  }

  /** Takes the energy of the weaker ball from both. */
  cancelOut(other: Ball): void {
    const energy = Math.min(this.energy, other.energy)
    this.weaken(energy)
    other.weaken(energy)
  }

  private weaken(energy: number): void {
    const rest = this.energy - energy
    this.state.energy = rest > ROUNDING ? rest : 0
  }
}

/** A ball for those who only read it. Only the game moves its balls. */
export type ReadonlyBall = Omit<Ball, 'move' | 'infect' | 'passOn' | 'cancelOut'>

/** A place where balls of different players met and cancelled each other out. */
export interface Meeting {
  /** The path, as in a ball. */
  readonly from: number
  readonly to: number
  /** How far from `from` towards `to`, from 0 to 1. */
  readonly progress: number
}

/** A ball that has no energy left, and where it lost the last of it. */
export interface UsedUp {
  readonly ball: Ball
  readonly at: Meeting
}

/**
 * Moves the balls by the given time. Returns those that are left, where balls met on the way, and
 * which ones were used up there.
 */
export function moveBalls(
  balls: readonly Ball[],
  seconds: number,
): { balls: Ball[]; meetings: Meeting[]; usedUp: UsedUp[] } {
  const meetings: Meeting[] = []
  const usedUp: UsedUp[] = []
  for (const { time, first, second } of findMeetings(balls, seconds)) {
    // An earlier meeting may have used one of them up.
    if (first.energy === 0 || second.energy === 0) continue
    first.cancelOut(second)
    // Right away, as the next meeting could take more energy from the one that is left.
    if (first.energy === 0) affectBall(second, first.kind)
    if (second.energy === 0) affectBall(first, second.kind)
    const { from, to, progress, speed } = first
    const at = { from, to, progress: progress + speed * time }
    meetings.push(at)
    for (const ball of [first, second]) if (ball.energy === 0) usedUp.push({ ball, at })
  }
  const left = balls.filter((ball) => ball.energy > 0)
  for (const ball of left) ball.move(seconds)
  // Poison may have taken the last energy.
  return { balls: left.filter((ball) => ball.energy > 0), meetings, usedUp }
}

/** The pairs of balls that meet within the given time, the earliest first. */
function findMeetings(balls: readonly Ball[], seconds: number) {
  const found: { time: number; first: Ball; second: Ball }[] = []
  balls.forEach((first, index) => {
    for (const second of balls.slice(index + 1)) {
      const time = meetingTime(first, second)
      if (time !== null && time <= seconds + ROUNDING) found.push({ time, first, second })
    }
  })
  return found.sort((a, b) => a.time - b.time)
}

/**
 * In how many seconds two balls meet, or null if they never do.
 *
 * Seen from the start of the first ball, both are points on a line from 0 to 1 that move with a
 * constant velocity. A second ball from the other end is at 1 - progress, with a negative velocity.
 * The gap between the points closes with the difference of the velocities, so they meet after
 * gap / difference seconds. This covers balls from opposite ends as well as a ball that catches up
 * with another. As the time is calculated, and the positions are not only compared after each step,
 * no ball can jump over another, however fast it is.
 */
function meetingTime(first: Ball, second: Ball): number | null {
  if (first.player === second.player) return null
  if (!first.kind.meetsBalls || !second.kind.meetsBalls) return null
  const sameWay = first.from === second.from && first.to === second.to
  const otherWay = first.from === second.to && first.to === second.from
  if (!sameWay && !otherWay) return null
  const position = sameWay ? second.progress : 1 - second.progress
  const velocity = sameWay ? second.speed : -second.speed
  const difference = first.speed - velocity
  // Both move alike, so the gap stays.
  if (difference === 0) return null
  const time = (position - first.progress) / difference
  const onPath = first.progress + first.speed * time <= 1 + ROUNDING
  // A time just below 0 is a meeting at the very end of the last step, off by rounding.
  return time >= -ROUNDING && onPath ? time : null
}

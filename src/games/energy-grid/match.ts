// What differs between the ways to play. The session runs each of them the same way.

import type { EnergyKind } from './model/energy-kind'
import type { Game } from './model/game'

/** One game, with what happens in it besides the moves of the player. */
export interface Match {
  readonly game: Game
  /** The game time in seconds at which `takeTurn` is to be called next. */
  readonly nextTurn: number
  /** E.g. lets the computers move. */
  takeTurn(): void
  /** Called once when the game is over, after this many seconds. Saves a new best result. */
  finish(seconds: number): Outcome
  /** Only if the game is against waves. */
  readonly waves?: WaveProgress
}

/** How far the waves have come. */
export interface WaveProgress {
  /** The number of the last wave that has started. */
  readonly number: number
  /** The game time in seconds at which the next wave starts. */
  readonly nextAt: number
  /** The indexes of the spawn points where the next wave will come in. */
  readonly nextSpawns: readonly number[]
  /** The kinds of special energy that it will have. Empty for an ordinary wave. */
  readonly nextKinds: readonly EnergyKind[]
}

/** How a finished game compares with the ones before. */
export interface Outcome {
  readonly newBest: boolean
  /** The best result from before the game, if there was one. */
  readonly previousBest?: number
}

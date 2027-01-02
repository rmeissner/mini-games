// What differs between the ways to play. The session runs each of them the same way.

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
}

/** How a finished game compares with the ones before. */
export interface Outcome {
  readonly newBest: boolean
  /** The best result from before the game, if there was one. */
  readonly previousBest?: number
}

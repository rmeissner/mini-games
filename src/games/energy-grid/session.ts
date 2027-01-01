// The state of play. The view changes it only by calling the session, and otherwise reads it.

import { Game, type ReadonlyGame } from './model/game'
import { LEVEL_1, type Level } from './model/level'

export interface SessionState {
  readonly game: ReadonlyGame
}

export interface Session {
  readonly state: SessionState
  /** Starts a new game. */
  start(): void
  /** Moves the game forward by the given time. */
  advance(seconds: number): void
}

export interface SessionOptions {
  level?: Level
  /** Called after each action, as the state may have changed. */
  onChange?: () => void
}

export function createSession({ level = LEVEL_1, onChange }: SessionOptions = {}): Session {
  let game = new Game(level)
  const state: { -readonly [Field in keyof SessionState]: SessionState[Field] } = {
    game,
  }

  function start(): void {
    game = new Game(level)
    state.game = game
    onChange?.()
  }

  function advance(seconds: number): void {
    game.advance(seconds)
    onChange?.()
  }

  return { state, start, advance }
}

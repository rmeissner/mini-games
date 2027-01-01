// The state of play, and the actions of the player. The view calls these and only reads the state.

import { Game, type ReadonlyGame } from './model/game'
import { LEVEL_1, type Level, YOU } from './model/level'

export interface SessionState {
  readonly game: ReadonlyGame
  /** One of your nodes, while you choose where it sends to. */
  readonly selected?: number
}

export interface Session {
  readonly state: SessionState
  /** Starts a new game. */
  start(): void
  /** A node was tapped, given by its index, or an empty place with null. */
  tap(node: number | null): void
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
    state.selected = undefined
    onChange?.()
  }

  function tap(node: number | null): void {
    const { selected } = state
    if (node === null || node === selected) state.selected = undefined
    else if (selected !== undefined && game.hasPath(selected, node)) send(selected, node)
    else state.selected = canSelect(node) ? node : undefined
    onChange?.()
  }

  /** Sends to the other node, or stops if it already does. This ends the selection. */
  function send(from: number, to: number): void {
    game.setFlow(YOU, from, game.nodes[from]?.flow === to ? null : to)
    state.selected = undefined
  }

  function canSelect(node: number): boolean {
    return game.winner === null && game.nodes[node]?.owner === YOU
  }

  function advance(seconds: number): void {
    game.advance(seconds)
    // The selected node may be lost by now.
    if (state.selected !== undefined && !canSelect(state.selected)) state.selected = undefined
    onChange?.()
  }

  return { state, start, tap, advance }
}

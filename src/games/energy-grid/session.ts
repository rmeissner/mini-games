// The state of play, and the actions of the player. The view calls these and only reads the state.

import type { Meeting } from './model/ball'
import { moveComputer } from './model/computer'
import { Game, type ReadonlyGame } from './model/game'
import { COMPUTER, LEVEL_1, type Level, type NodeType, YOU } from './model/level'
import type { ReadonlyNode } from './model/node'
import { ROUNDING } from './model/rounding'

/** The computer moves each time this many seconds of game time have passed. */
const COMPUTER_EVERY = 2

export interface SessionState {
  readonly game: ReadonlyGame
  /** One of your nodes, while you choose where it sends to. */
  readonly selected?: number
  /** Whether the next tap on a connected node discharges the selected one. */
  readonly discharging: boolean
  /** One of your nodes, while you choose what it becomes. No time passes meanwhile. */
  readonly choosing?: number
  /** The seconds that the game has run, without pauses. */
  readonly time: number
  readonly paused: boolean
  /** Whether the result of the finished game is to be shown. */
  readonly resultOpen: boolean
  /** Where balls met in the last advance. Each advance has a new list. */
  readonly meetings: readonly Meeting[]
}

export interface Session {
  readonly state: SessionState
  /** Starts a new game. */
  start(): void
  /** A node was tapped, given by its index, or an empty place with null. */
  tap(node: number | null): void
  /** Turns discharging on, if the selected node has enough energy, or off again. */
  toggleDischarge(): void
  /**
   * Upgrades the selected node, if it can be. If its type has choices, this only opens the choice.
   * Both end the selection.
   */
  upgrade(): void
  /** Upgrades the node that is being chosen for to one of the choices of its type. */
  choose(type: NodeType): void
  /** Ends the choice without an upgrade. */
  cancelChoice(): void
  /** Moves the game forward by the given time, unless it is paused, over or waits for a choice. */
  advance(seconds: number): void
  /** Stops the time and ends the selection, until resume is called. */
  pause(): void
  resume(): void
  closeResult(): void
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
    discharging: false,
    time: 0,
    paused: false,
    resultOpen: false,
    meetings: [],
  }
  /** The game time of the next move of the computer. */
  let nextMove = COMPUTER_EVERY

  function start(): void {
    game = new Game(level)
    state.game = game
    endSelection()
    state.choosing = undefined
    state.time = 0
    state.paused = false
    state.resultOpen = false
    state.meetings = []
    nextMove = COMPUTER_EVERY
    onChange?.()
  }

  function tap(node: number | null): void {
    if (state.paused || state.choosing !== undefined) return
    const { selected } = state
    if (node === null || node === selected) endSelection()
    else if (selected !== undefined && game.hasPath(selected, node)) sendEnergy(selected, node)
    else select(node)
    onChange?.()
  }

  /** Discharges or changes the flow, as chosen with the button. This ends the selection. */
  function sendEnergy(from: number, to: number): void {
    if (state.discharging) game.discharge(YOU, from, to)
    else toggleFlow(from, to)
    endSelection()
  }

  /** Sends to the other node, or stops if it already does. */
  function toggleFlow(from: number, to: number): void {
    game.setFlow(YOU, from, game.nodes[from]?.flow === to ? null : to)
  }

  function select(node: number): void {
    endSelection()
    if (canSelect(node)) state.selected = node
  }

  function endSelection(): void {
    state.selected = undefined
    state.discharging = false
  }

  function toggleDischarge(): void {
    if (state.discharging) state.discharging = false
    else if (selectedNode(state)?.canDischarge) state.discharging = true
    onChange?.()
  }

  function upgrade(): void {
    const { selected } = state
    const node = selectedNode(state)
    // A full node can still be selected after the end, and no choice is to open then.
    if (selected === undefined || !node?.canUpgrade || game.winner !== null) return
    if (node.type.choices.length > 0) state.choosing = selected
    else game.upgrade(YOU, selected)
    endSelection()
    onChange?.()
  }

  function choose(type: NodeType): void {
    if (state.choosing === undefined) return
    game.upgrade(YOU, state.choosing, type)
    state.choosing = undefined
    onChange?.()
  }

  function cancelChoice(): void {
    if (state.choosing === undefined) return
    state.choosing = undefined
    onChange?.()
  }

  function canSelect(node: number): boolean {
    return game.winner === null && game.nodes[node]?.owner === YOU
  }

  function advance(seconds: number): void {
    if (state.paused || state.choosing !== undefined || game.winner !== null) return
    state.meetings = run(seconds)
    // The selected node may be lost by now.
    if (state.selected !== undefined && !canSelect(state.selected)) endSelection()
    if (game.winner !== null) state.resultOpen = true
    onChange?.()
  }

  /**
   * Runs the game in parts that end when the computer moves, so that it moves at the same game
   * time, however long the frames are. Returns where balls met in all parts.
   */
  function run(seconds: number): Meeting[] {
    const meetings: Meeting[] = []
    let left = seconds
    while (left > 0 && game.winner === null) {
      const part = Math.min(left, nextMove - state.time)
      meetings.push(...game.advance(part))
      state.time += part
      left -= part
      // Adding fractions is not exact, so the time may be just short of the move.
      if (state.time > nextMove - ROUNDING) {
        moveComputer(game, COMPUTER)
        nextMove += COMPUTER_EVERY
      }
    }
    return meetings
  }

  function pause(): void {
    if (game.winner !== null) return
    state.paused = true
    endSelection()
    onChange?.()
  }

  function resume(): void {
    state.paused = false
    onChange?.()
  }

  function closeResult(): void {
    state.resultOpen = false
    onChange?.()
  }

  return {
    state,
    start,
    tap,
    toggleDischarge,
    upgrade,
    choose,
    cancelChoice,
    advance,
    pause,
    resume,
    closeResult,
  }
}

/** The node that is selected, if any. */
export function selectedNode({ game, selected }: SessionState): ReadonlyNode | undefined {
  return selected === undefined ? undefined : game.nodes[selected]
}

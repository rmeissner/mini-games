// The state of play, and the actions of the player. The view calls these and only reads the state.

import type { Meeting } from './model/ball'
import { moveComputer } from './model/computer'
import { type Difficulty, STRATEGIES } from './model/difficulty'
import { Game, type ReadonlyGame } from './model/game'
import { COMPUTERS, DIAMOND, type GameMap, type NodeType, YOU } from './model/map'
import type { ReadonlyNode } from './model/node'
import { ROUNDING } from './model/rounding'
import type { ReadonlyShield } from './model/shield'
import { nextSpeed, SPEEDS, type Speed } from './model/speed'
import { loadBestTime, loadSpeed, saveBestTime, saveSpeed } from './model/storage'

/** The part of the speed that is left while the finger is down on a node of yours, so you can aim. */
const DRAG_SPEED = 0.25

/** The real seconds that you hold a node until its ring is closed, for a discharge. */
const HOLD_SECONDS = 0.5

/**
 * What you do on the board: 'send' drags from your nodes, 'link' links the selected node with the
 * next press, and 'shield' casts your shield on the next one.
 */
export type Mode = 'send' | 'link' | 'shield'

export interface Drag {
  /** One of your nodes, where the drag started. */
  readonly from: number
  /**
   * The nodes that it has reached so far, without `from`. They stay while the finger is elsewhere,
   * so that it can go on from there.
   */
  readonly route: readonly number[]
  /** What letting go does now. The view previews exactly this. */
  readonly action: 'send' | 'discharge' | 'store' | 'none'
  /** How much of the ring has closed, from 0 to 1. At 1, the drag discharges. */
  readonly charge: number
}

export interface SessionState {
  readonly game: ReadonlyGame
  /** One of your nodes, while you use it. */
  readonly selected?: number
  /** Set while you drag from one of your nodes. */
  readonly drag?: Drag
  /** 'send' unless a button has turned on something else. */
  readonly mode: Mode
  /** One of your nodes, while you choose what it becomes. No time passes meanwhile. */
  readonly choosing?: number
  /** The seconds of game time, which pass slower or faster than real ones, depending on the speed. */
  readonly time: number
  readonly paused: boolean
  /** How fast the game runs. It stays for the next game, also after the app was closed. */
  readonly speed: Speed
  /** Whether the result of the finished game is to be shown. */
  readonly resultOpen: boolean
  /** Whether the finished game set a new best time. */
  readonly newBest: boolean
  /** The best time in seconds from before the finished game, if there was one. */
  readonly previousBest?: number
  /** Where balls met in the last advance. Each advance has a new list. */
  readonly meetings: readonly Meeting[]
}

export interface Session {
  readonly state: SessionState
  /** Starts a new game on this map and difficulty. */
  start(map: GameMap, difficulty: Difficulty): void
  /** Starts a new game on the same map and difficulty. */
  restart(): void
  /** The finger went down on a node, given by its index, or on an empty place with null. */
  press(node: number | null): void
  /** The finger has moved on to another node, or to an empty place with null. */
  dragTo(node: number | null): void
  /** The finger was lifted, which does what the drag shows. */
  release(): void
  /** Ends the drag without an action. */
  cancelDrag(): void
  /** Turns linking on, if the type of the selected node can link, or off again. */
  toggleLink(): void
  /** Turns casting your shield on, if it is ready, or off again. Turning it on ends the selection. */
  toggleShield(): void
  /**
   * Upgrades the selected node, if it can be. If its type has choices, this only opens the choice.
   */
  upgrade(): void
  /** Upgrades the node that is being chosen for to one of the choices of its type. */
  choose(type: NodeType): void
  /** Ends the choice without an upgrade. */
  cancelChoice(): void
  /**
   * Moves the game forward, unless it is paused, over or waits for a choice. It is given the real
   * time that has passed, and runs at its speed, or slower during a drag.
   */
  advance(seconds: number): void
  /** Stops the time and ends the selection, until resume is called. */
  pause(): void
  resume(): void
  /** Goes on with a paused game at the same speed, or else changes to the next speed. */
  play(): void
  closeResult(): void
}

export interface SessionOptions {
  map?: GameMap
  difficulty?: Difficulty
  /** Called after each action, as the state may have changed. */
  onChange?: () => void
}

export function createSession({
  map = DIAMOND,
  difficulty = 'normal',
  onChange,
}: SessionOptions = {}): Session {
  let current = { map, difficulty }
  let game = new Game(map)
  const state: { -readonly [Field in keyof SessionState]: SessionState[Field] } = {
    game,
    mode: 'send',
    time: 0,
    paused: false,
    speed: loadSpeed(),
    resultOpen: false,
    newBest: false,
    meetings: [],
  }
  /** The node below the finger during a drag, or null for an empty place. */
  let over: number | null = null
  /** Whether the finger has left the node during the drag, which ends the hold. */
  let hasLeft = false
  /** The game time of the next move of the computer. */
  let nextMove = STRATEGIES[current.difficulty].moveEvery

  function start(map: GameMap, difficulty: Difficulty): void {
    current = { map, difficulty }
    restart()
  }

  function restart(): void {
    game = new Game(current.map)
    state.game = game
    endSelection()
    state.choosing = undefined
    state.time = 0
    state.paused = false
    state.resultOpen = false
    state.newBest = false
    state.previousBest = undefined
    state.meetings = []
    nextMove = STRATEGIES[current.difficulty].moveEvery
    changed()
  }

  /** Reports a change. What the drag does may have changed with it. */
  function changed(): void {
    if (state.drag) state.drag = aim(state.drag)
    onChange?.()
  }

  /** The drag with what letting go does now, as this and the paths may have changed. */
  function aim(drag: Drag): Drag {
    const route = game.openPart(drag.from, drag.route)
    return { ...drag, route, action: actionOf(drag, route) }
  }

  function actionOf({ from, charge }: Drag, route: readonly number[]): Drag['action'] {
    const charged = charge === 1
    // A charged drag into empty space does nothing, so that a discharge can be cancelled.
    if (over === null) return charged ? 'none' : 'store'
    // E.g. on the start, or on a node that the route cannot reach.
    if (over !== route.at(-1)) return 'none'
    if (!charged) return 'send'
    return game.nodes[from]?.canDischarge ? 'discharge' : 'none'
  }

  /** The route once the finger has reached a node, or an empty place with null. */
  function routeTo({ from, route }: Drag, node: number | null): readonly number[] {
    if (node === null) return route
    if (node === from) return []
    const index = route.indexOf(node)
    if (index >= 0) return route.slice(0, index + 1)
    // Goes on from the last node with a path to it, which drops what is behind that one.
    const kept = [from, ...route].findLastIndex((stop) => game.hasPath(stop, node))
    return kept < 0 ? route : [...route.slice(0, kept), node]
  }

  function press(node: number | null): void {
    if (state.paused || state.choosing !== undefined) return
    const { selected, mode } = state
    state.drag = undefined
    if (node !== null && mode === 'shield' && game.canShield(YOU, node)) {
      game.castShield(YOU, node)
      state.mode = 'send'
    } else if (
      node !== null &&
      selected !== undefined &&
      mode === 'link' &&
      game.canLink(selected, node)
    ) {
      toggleLinkTo(selected, node)
      state.mode = 'send'
    } else if (node !== null && canSelect(node)) {
      // A button that is on stays on for a press of the selected node.
      if (node !== selected) state.mode = 'send'
      state.selected = node
      over = node
      hasLeft = false
      state.drag = { from: node, route: [], action: 'none', charge: 0 }
    } else endSelection()
    changed()
  }

  function dragTo(node: number | null): void {
    const { drag } = state
    if (!drag) return
    over = node
    if (node !== drag.from) hasLeft = true
    // A ring that is not closed yet opens again once the finger leaves the node.
    const charge = node === drag.from || drag.charge === 1 ? drag.charge : 0
    state.drag = { ...drag, charge, route: routeTo(drag, node) }
    // Linking takes a press, so a drag sends.
    if (state.mode === 'link') state.mode = 'send'
    changed()
  }

  function release(): void {
    const { drag } = state
    if (!drag) return
    state.drag = undefined
    const { from, route, action } = drag
    // To store, the node gets an empty route, which stops it.
    if (action === 'store') game.setRoute(YOU, from, [])
    else if (action === 'send') game.setRoute(YOU, from, route)
    else if (action === 'discharge') game.discharge(YOU, from, route)
    changed()
  }

  function cancelDrag(): void {
    state.drag = undefined
    changed()
  }

  /** Links to the other node, or ends the link if it is linked to it. */
  function toggleLinkTo(from: number, to: number): void {
    game.setLink(YOU, from, game.nodes[from]?.linkedTo === to ? null : to)
  }

  function endSelection(): void {
    state.selected = undefined
    state.drag = undefined
    state.mode = 'send'
  }

  function toggleLink(): void {
    if (state.mode === 'link') state.mode = 'send'
    else if (selectedNode(state)?.type.link) state.mode = 'link'
    changed()
  }

  function toggleShield(): void {
    if (state.paused || state.choosing !== undefined || game.winner !== null) return
    const turnsOn = state.mode !== 'shield' && yourShield(state)?.isReady
    endSelection()
    if (turnsOn) state.mode = 'shield'
    changed()
  }

  function upgrade(): void {
    const { selected } = state
    const node = selectedNode(state)
    // A node with enough energy can still be selected after the end, and no choice is to open then.
    if (selected === undefined || !node?.canUpgrade || game.winner !== null) return
    if (node.type.choices.length > 0) {
      state.choosing = selected
      state.drag = undefined
    } else game.upgrade(YOU, selected)
    state.mode = 'send'
    changed()
  }

  function choose(type: NodeType): void {
    if (state.choosing === undefined) return
    game.upgrade(YOU, state.choosing, type)
    state.choosing = undefined
    changed()
  }

  function cancelChoice(): void {
    if (state.choosing === undefined) return
    state.choosing = undefined
    changed()
  }

  function canSelect(node: number): boolean {
    return game.winner === null && game.nodes[node]?.owner === YOU
  }

  function advance(seconds: number): void {
    if (state.paused || state.choosing !== undefined || game.winner !== null) return
    hold(seconds)
    state.meetings = run(seconds * SPEEDS[state.speed] * (state.drag ? DRAG_SPEED : 1))
    // The selected node may be lost by now.
    if (state.selected !== undefined && !canSelect(state.selected)) endSelection()
    if (game.winner !== null) finish()
    changed()
  }

  /** Records the time if you have won, and opens the result. */
  function finish(): void {
    endSelection()
    const { map, difficulty } = current
    state.previousBest = loadBestTime(map.id, difficulty)
    state.newBest = game.winner === YOU && saveBestTime(map.id, difficulty, state.time)
    state.resultOpen = true
  }

  /** Closes the ring while the finger holds the node, in real time. */
  function hold(seconds: number): void {
    const { drag } = state
    if (!drag || hasLeft || !game.nodes[drag.from]?.canDischarge) return
    const charge = Math.min(1, drag.charge + seconds / HOLD_SECONDS)
    // The next drag discharges, so a button that is on gives way.
    if (charge === 1) state.mode = 'send'
    state.drag = { ...drag, charge }
  }

  /**
   * Runs the game in parts that end when the computers move, so that they move at the same game
   * time, however long the frames are. Returns where balls met in all parts.
   */
  function run(seconds: number): Meeting[] {
    const strategy = STRATEGIES[current.difficulty]
    const meetings: Meeting[] = []
    let left = seconds
    while (left > 0 && game.winner === null) {
      const part = Math.min(left, nextMove - state.time)
      meetings.push(...game.advance(part))
      state.time += part
      left -= part
      // Adding fractions is not exact, so the time may be just short of the move.
      if (state.time > nextMove - ROUNDING) {
        for (const computer of COMPUTERS) moveComputer(game, computer, strategy)
        nextMove += strategy.moveEvery
      }
    }
    return meetings
  }

  function pause(): void {
    if (game.winner !== null) return
    state.paused = true
    endSelection()
    changed()
  }

  function resume(): void {
    state.paused = false
    changed()
  }

  function play(): void {
    if (game.winner !== null) return
    if (state.paused) {
      resume()
      return
    }
    state.speed = nextSpeed(state.speed)
    saveSpeed(state.speed)
    changed()
  }

  function closeResult(): void {
    state.resultOpen = false
    changed()
  }

  return {
    state,
    start,
    restart,
    press,
    dragTo,
    release,
    cancelDrag,
    toggleLink,
    toggleShield,
    upgrade,
    choose,
    cancelChoice,
    advance,
    pause,
    resume,
    play,
    closeResult,
  }
}

/** Whether the selected node can do something with the other one, in the current mode. */
export function canUse(
  { game, mode }: Pick<SessionState, 'game' | 'mode'>,
  selected: number,
  other: number,
): boolean {
  return mode === 'link' ? game.canLink(selected, other) : game.hasPath(selected, other)
}

/** The node that letting go would send or discharge to, if any. */
export function targetOf({ action, route }: Drag): number | undefined {
  return action === 'send' || action === 'discharge' ? route.at(-1) : undefined
}

/** Your shield, unless you have lost. */
export function yourShield({ game }: Pick<SessionState, 'game'>): ReadonlyShield | undefined {
  return game.shields.find(({ player }) => player === YOU)
}

/** The node that is selected, if any. */
export function selectedNode({ game, selected }: SessionState): ReadonlyNode | undefined {
  return selected === undefined ? undefined : game.nodes[selected]
}

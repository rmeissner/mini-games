// What happens on the board only for a moment: flashes, e.g. where balls cancel out, and pulses around
// nodes with a new owner or another level. draw-flash.ts and draw-node.ts draw them.

import type { GameEvent, ReadonlyGame } from '../model/game'
import type { Player } from '../model/map'
import type { SessionState } from '../session'

/** How long a flash is seen. */
const FLASH_SECONDS: Readonly<Record<GameEvent['what'], number>> = {
  meeting: 0.25,
  blast: 0.5,
  return: 0.6,
}
const PULSE_SECONDS = 0.6

export interface Flash extends GameEvent {
  /** From 0 when it starts to 1 when it ends. */
  readonly age: number
}

export interface Pulse {
  readonly node: number
  /** The new owner, or null for a node that became neutral. */
  readonly owner: Player | null
  /** Whether it has lost a level to rust. */
  readonly rusted: boolean
  /** As in a flash. */
  readonly age: number
}

export interface EffectsState {
  readonly flashes: readonly Flash[]
  readonly pulses: readonly Pulse[]
}

export interface Effects {
  readonly state: EffectsState
  /** Starts the effects for what has happened since the last call. */
  follow(session: SessionState): void
  /** Lets the effects age, unless paused. Returns whether this changed anything. */
  pass(seconds: number, paused: boolean): boolean
}

/** There are no effects while lessMotion matches. */
export function createEffects(lessMotion: { readonly matches: boolean }): Effects {
  const state: { -readonly [Field in keyof EffectsState]: EffectsState[Field] } = {
    flashes: [],
    pulses: [],
  }
  // What was there at the last call.
  let game: ReadonlyGame | undefined
  let owners: readonly (Player | null)[] = []
  let levels: readonly number[] = []
  let events: SessionState['events'] = []

  function follow(session: SessionState): void {
    // Nothing of an old game is shown in a new one.
    if (session.game !== game || lessMotion.matches) {
      state.flashes = []
      state.pulses = []
    }
    if (session.game === game && !lessMotion.matches) {
      // The same list is seen again after a tap or a change of size.
      if (session.events !== events) addFlashes(session.events)
      addPulses(session.game)
    }
    game = session.game
    owners = session.game.nodes.map((node) => node.owner)
    levels = session.game.nodes.map((node) => node.level)
    events = session.events
  }

  function addFlashes(added: readonly GameEvent[]): void {
    state.flashes = [...state.flashes, ...added.map((event) => ({ ...event, age: 0 }))]
  }

  function addPulses({ nodes }: ReadonlyGame): void {
    const changed = nodes.flatMap(({ owner, level }, node) => {
      const before = levels[node] ?? level
      const isSame = owner === owners[node]
      if (isSame && level === before) return []
      // A node that is lost falls back to level 1 too, but not because of rust.
      return [{ node, owner, rusted: isSame && level < before, age: 0 }]
    })
    state.pulses = [...state.pulses, ...changed]
  }

  function pass(seconds: number, paused: boolean): boolean {
    if (paused || state.flashes.length + state.pulses.length === 0) return false
    state.flashes = older(state.flashes, ({ what }) => seconds / FLASH_SECONDS[what])
    state.pulses = older(state.pulses, () => seconds / PULSE_SECONDS)
    return true
  }

  return { state, follow, pass }
}

/** The effects after the given share of the life of each, without those that have ended. */
function older<Effect extends { readonly age: number }>(
  effects: readonly Effect[],
  shareOf: (effect: Effect) => number,
): Effect[] {
  return effects
    .map((effect) => ({ ...effect, age: effect.age + shareOf(effect) }))
    .filter((effect) => effect.age < 1)
}

// What happens on the board only for a moment: sparks where balls cancel out, and pulses around
// nodes with a new owner or a higher level. draw-ball.ts and draw-node.ts draw them.

import type { Meeting } from '../model/ball'
import type { ReadonlyGame } from '../model/game'
import type { Player } from '../model/level'
import type { SessionState } from '../session'

const SPARK_SECONDS = 0.25
const PULSE_SECONDS = 0.6

export interface Spark extends Meeting {
  /** From 0 when it starts to 1 when it ends. */
  readonly age: number
}

export interface Pulse {
  readonly node: number
  /** The new owner, or null for a node that became neutral. */
  readonly owner: Player | null
  /** As in a spark. */
  readonly age: number
}

export interface EffectsState {
  readonly sparks: readonly Spark[]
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
    sparks: [],
    pulses: [],
  }
  // What was there at the last call.
  let game: ReadonlyGame | undefined
  let owners: readonly (Player | null)[] = []
  let levels: readonly number[] = []
  let meetings: SessionState['meetings'] = []

  function follow(session: SessionState): void {
    // Nothing of an old game is shown in a new one.
    if (session.game !== game || lessMotion.matches) {
      state.sparks = []
      state.pulses = []
    }
    if (session.game === game && !lessMotion.matches) {
      // The same list is seen again after a tap or a change of size.
      if (session.meetings !== meetings) addSparks(session.meetings)
      addPulses(session.game)
    }
    game = session.game
    owners = session.game.nodes.map((node) => node.owner)
    levels = session.game.nodes.map((node) => node.level)
    meetings = session.meetings
  }

  function addSparks(places: readonly Meeting[]): void {
    state.sparks = [...state.sparks, ...places.map((place) => ({ ...place, age: 0 }))]
  }

  function addPulses({ nodes }: ReadonlyGame): void {
    // A node that falls back to level 1 has a new owner, so only a rise counts for the level.
    const changed = nodes.flatMap(({ owner, level }, node) =>
      owner !== owners[node] || level > (levels[node] ?? level) ? [{ node, owner, age: 0 }] : [],
    )
    state.pulses = [...state.pulses, ...changed]
  }

  function pass(seconds: number, paused: boolean): boolean {
    if (paused || state.sparks.length + state.pulses.length === 0) return false
    state.sparks = older(state.sparks, seconds / SPARK_SECONDS)
    state.pulses = older(state.pulses, seconds / PULSE_SECONDS)
    return true
  }

  return { state, follow, pass }
}

/** The effects after the given share of their life, without those that have ended. */
function older<Effect extends { readonly age: number }>(
  effects: readonly Effect[],
  share: number,
): Effect[] {
  return effects
    .map((effect) => ({ ...effect, age: effect.age + share }))
    .filter((effect) => effect.age < 1)
}

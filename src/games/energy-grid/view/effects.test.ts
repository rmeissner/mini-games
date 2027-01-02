import { describe, expect, it } from 'vitest'
import { SPECIAL } from '../model/energy-kind'
import { Game } from '../model/game'
import { COMPUTER, type Grid, type NodeType, YOU } from '../model/map'
import type { SessionState } from '../session'
import { createEffects, type Effects } from './effects'

/**
 * Your node 0 can send to node 1 of the computer, which is easy to take. The computer has its main
 * node 2 elsewhere, so the game goes on.
 */
const type: NodeType = {
  capacity: 10,
  production: 0,
  sending: 2,
  kept: 0.5,
  maxLevel: 5,
  boost: 0.2,
  armor: 0.1,
  upgradeCost: 1,
  kind: 'basic',
  ballSpeed: 1,
  dischargeSpeed: 1,
  shield: false,
  shieldBonus: 0,
  link: false,
  linkBoost: 1,
  choices: [],
}
const node = { column: 0, row: 0, main: true, type }
const MAP: Grid = {
  nodes: [
    { ...node, owner: YOU, energy: 5 },
    { ...node, main: false, type: { ...type, capacity: 2 }, owner: COMPUTER, energy: 0 },
    { ...node, owner: COMPUTER, energy: 0 },
  ],
  paths: [[0, 1]],
}

const MEETING = { what: 'meeting', from: 0, to: 1, progress: 0.5 } as const

function stateOf(game: Game, events: SessionState['events'] = []): SessionState {
  return {
    game,
    events,
    mode: 'send',
    time: 0,
    paused: false,
    speed: 'normal',
    resultOpen: false,
    newBest: false,
  }
}

/** Effects that have seen the start of a game, and then a place where balls met. */
function sparking(lessMotion = { matches: false }): { effects: Effects; state: SessionState } {
  const game = new Game(MAP)
  const effects = createEffects(lessMotion)
  effects.follow(stateOf(game))
  const state = stateOf(game, [MEETING])
  effects.follow(state)
  return { effects, state }
}

describe('energy grid effects', () => {
  it('starts a flash for each place, once', () => {
    const { effects, state } = sparking()
    effects.follow(state)

    expect(effects.state.flashes).toEqual([{ ...MEETING, age: 0 }])
  })

  it('starts a pulse when a node becomes neutral or gets a new owner', () => {
    const game = new Game(MAP)
    const effects = createEffects({ matches: false })
    effects.follow(stateOf(game))
    game.setRoute(YOU, 0, [1])

    // The first ball arrives, and half a second later the second one.
    game.advance(5.1)
    effects.follow(stateOf(game))
    expect(effects.state.pulses).toEqual([{ node: 1, owner: null, rusted: false, age: 0 }])

    game.advance(0.5)
    effects.follow(stateOf(game))
    expect(effects.state.pulses[1]).toEqual({ node: 1, owner: YOU, rusted: false, age: 0 })
  })

  it('starts a pulse for an upgrade, and only one when that node is lost', () => {
    const map: Grid = {
      ...MAP,
      nodes: [
        { ...node, owner: YOU, energy: 10 },
        { ...node, owner: COMPUTER, energy: 5 },
      ],
    }
    const game = new Game(map)
    const effects = createEffects({ matches: false })
    effects.follow(stateOf(game))

    game.upgrade(YOU, 0)
    effects.follow(stateOf(game))
    expect(effects.state.pulses).toEqual([{ node: 0, owner: YOU, rusted: false, age: 0 }])

    game.discharge(COMPUTER, 1, [0])
    game.advance(6)
    effects.follow(stateOf(game))
    expect(effects.state.pulses.slice(1)).toEqual([{ node: 0, owner: null, rusted: false, age: 0 }])
  })

  it('marks the pulse of a node that lost a level to rust', () => {
    const rusting: Grid = {
      nodes: [{ ...node, type: { ...type, upgradeCost: 0 }, owner: YOU, energy: 10 }],
      paths: [],
      spawns: [{ column: -1, row: 0, node: 0 }],
    }
    const game = new Game(rusting)
    // Rust only takes levels above 2.
    game.upgrade(YOU, 0)
    game.upgrade(YOU, 0)
    const effects = createEffects({ matches: false })
    effects.follow(stateOf(game))

    game.spawn(0, 1, undefined, SPECIAL.rust)
    game.advance(6)
    effects.follow(stateOf(game))
    expect(effects.state.pulses).toEqual([{ node: 0, owner: YOU, rusted: true, age: 0 }])
  })

  it('shows an explosion for longer than where balls met', () => {
    const effects = createEffects({ matches: false })
    const game = new Game(MAP)
    effects.follow(stateOf(game))
    effects.follow(stateOf(game, [MEETING, { ...MEETING, what: 'blast' }]))

    effects.pass(0.3, false)
    expect(effects.state.flashes.map(({ what }) => what)).toEqual(['blast'])
  })

  it('ends the effects after a short time', () => {
    const { effects } = sparking()

    expect(effects.pass(0.1, false)).toBe(true)
    expect(effects.state.flashes[0]?.age).toBeGreaterThan(0)
    effects.pass(1, false)
    expect(effects.state.flashes).toEqual([])
    expect(effects.pass(0.1, false)).toBe(false)
  })

  it('lets them stand still while paused', () => {
    const { effects } = sparking()

    expect(effects.pass(1, true)).toBe(false)
    expect(effects.state.flashes).toEqual([{ ...MEETING, age: 0 }])
  })

  it('shows nothing of an old game in a new one', () => {
    const { effects } = sparking()
    // The owner differs from that in the old game.
    const map: Grid = { ...MAP, nodes: MAP.nodes.toReversed() }

    effects.follow(stateOf(new Game(map)))

    expect(effects.state).toEqual({ flashes: [], pulses: [] })
  })

  it('has no effects with less motion, also if that is set later', () => {
    const lessMotion = { matches: true }
    expect(sparking(lessMotion).effects.state.flashes).toEqual([])

    lessMotion.matches = false
    const { effects, state } = sparking(lessMotion)
    lessMotion.matches = true
    effects.follow(state)
    expect(effects.state.flashes).toEqual([])
  })
})

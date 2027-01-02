// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { ORDINARY } from './model/energy-kind'
import { WAVES, YOU } from './model/map'
import { buyPowerUp, NO_POWER_UPS, POWER_UP_IDS, POWER_UPS } from './model/power-ups'
import { loadBestWave, loadSavings, saveBestWave, saveSavings } from './model/storage'
import { WAVE } from './model/waves'
import { createSession } from './session'
import { createSurvivalMatch, type SurvivalMatch } from './survival'

/** Random numbers that are the same each time. */
function seeded(seed: number): () => number {
  let value = seed
  return () => {
    value = (1664525 * value + 1013904223) >>> 0
    return value / 2 ** 32
  }
}

/** A session with a match in Survival Mode. */
function start(random: () => number = () => 0) {
  let match: SurvivalMatch | undefined
  const session = createSession({
    newMatch: () => {
      match = createSurvivalMatch(random)
      return match
    },
  })
  return { session, waves: () => match?.waves }
}

describe('survival match', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('starts the first wave right away', () => {
    const { session, waves } = start()
    expect(waves()).toEqual({
      number: 1,
      nextAt: WAVE.every,
      nextSpawns: [1],
      nextKinds: [ORDINARY],
    })

    session.advance(0.1)
    expect(session.state.game.balls).toHaveLength(1)
    expect(session.state.game.balls[0]).toMatchObject({ player: WAVES, to: 1, energy: 1 })

    // The next ones follow with a gap.
    session.advance(WAVE.gap)
    expect(session.state.game.balls).toHaveLength(2)
  })

  it('starts a wave every few seconds', () => {
    const { session, waves } = start()
    session.advance(WAVE.every - 0.1)
    expect(waves()?.number).toBe(1)

    session.advance(0.2)
    expect(waves()).toMatchObject({ number: 2, nextAt: 2 * WAVE.every })
  })

  it('plays the same however long the frames are', () => {
    const [short, long] = [start(), start()]
    for (let frame = 0; frame < 800; frame++) short.session.advance(0.1)
    long.session.advance(80)

    expect(short.waves()).toEqual(long.waves())
    expect(short.session.state.game.collected).toBeCloseTo(long.session.state.game.collected)
  })

  it('is lost at some point when you do nothing, and saves the last wave', () => {
    const { session, waves } = start()
    session.advance(1000)

    expect(session.state.game.winner).toBe(WAVES)
    expect(session.state).toMatchObject({ newBest: true, previousBest: undefined })
    expect(loadBestWave()).toBe(waves()?.number)
  })

  it('starts no wave after the end, also if both are within one frame', () => {
    const short = start()
    while (short.session.state.game.winner === null) short.session.advance(0.1)
    const long = start()
    long.session.advance(1000)

    expect(long.waves()).toEqual(short.waves())
  })

  it('keeps a better run from before', () => {
    saveBestWave(99)
    const { session } = start()
    session.advance(1000)

    expect(session.state).toMatchObject({ newBest: false, previousBest: 99 })
    expect(loadBestWave()).toBe(99)
  })

  it('saves the collected energy with each wave and at the end', () => {
    saveSavings({ energy: 100, powerUps: NO_POWER_UPS })
    const { session } = start()
    session.advance(3 * WAVE.every - 1)
    const before = loadSavings().energy
    expect(before).toBeLessThan(100 + Math.floor(session.state.game.collected))

    session.advance(1.1)
    expect(loadSavings().energy).toBeGreaterThan(before)
    session.advance(1000)
    expect(loadSavings().energy).toBe(100 + Math.floor(session.state.game.collected))
  })

  it('starts with the power-ups that you have', () => {
    saveSavings({ energy: 0, powerUps: { ...NO_POWER_UPS, capacity: 1 } })
    const { session } = start()

    expect(session.state.game.nodes.find(({ main }) => main)?.capacity).toBeCloseTo(33)
  })

  it('starts over with the first wave', () => {
    const { session, waves } = start()
    session.advance(50)
    session.restart()

    expect(waves()).toMatchObject({ number: 1, nextAt: WAVE.every })
  })

  describe('with a player who upgrades the main node whenever possible', () => {
    /** Plays until the end, and returns how many minutes it took. */
    function play(): number {
      const match = createSurvivalMatch(seeded(1))
      const session = createSession({ newMatch: () => match })
      const { game } = match
      const main = game.nodes.findIndex((node) => node.main)
      // An hour, so that the test also ends if nobody ever loses.
      while (game.winner === null && session.state.time < 3600) {
        session.advance(1)
        game.upgrade(YOU, main)
      }
      expect(game.winner).toBe(WAVES)
      return session.state.time / 60
    }

    it('lasts a few minutes at first, and is enough for a power-up', () => {
      const minutes = play()
      expect(minutes).toBeGreaterThan(3)
      expect(minutes).toBeLessThan(7)
      expect(buyPowerUp(loadSavings(), 'capacity').powerUps.capacity).toBe(1)
    })

    it('lasts longer with power-ups, but not forever', () => {
      const before = play()
      const most = POWER_UP_IDS.map((id) => [id, Math.min(POWER_UPS[id].limit, 1000)])
      saveSavings({ energy: 0, powerUps: Object.fromEntries(most) })
      expect(play()).toBeGreaterThan(before)
    })
  })
})

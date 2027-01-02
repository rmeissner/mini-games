// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { WAVES } from './model/map'
import { loadBestWave, saveBestWave } from './model/storage'
import { WAVE } from './model/waves'
import { createSession } from './session'
import { createSurvivalMatch, type SurvivalMatch } from './survival'

/** Random numbers that are the same each time. With the seed 3, you lose just before a new wave. */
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

  it('starts a wave every few seconds, and tells before where it comes in', () => {
    const { session, waves } = start()
    expect(waves()).toEqual({ number: 0, nextAt: WAVE.every, nextSpawns: [0] })

    session.advance(WAVE.every - 0.1)
    expect(session.state.game.balls).toEqual([])

    session.advance(0.2)
    expect(waves()).toMatchObject({ number: 1, nextAt: 2 * WAVE.every })
    expect(session.state.game.balls).toHaveLength(1)
    expect(session.state.game.balls[0]).toMatchObject({ player: WAVES, to: 0, energy: 1 })

    // The next ones follow with a gap.
    session.advance(WAVE.gap)
    expect(session.state.game.balls).toHaveLength(2)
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
    const short = start(seeded(3))
    while (short.session.state.game.winner === null) short.session.advance(0.1)
    const long = start(seeded(3))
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

  it('starts over with the first wave', () => {
    const { session, waves } = start()
    session.advance(50)
    session.restart()

    expect(waves()).toMatchObject({ number: 0, nextAt: WAVE.every })
  })
})

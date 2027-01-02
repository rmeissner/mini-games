import { describe, expect, it } from 'vitest'
import { BALL_SPEED } from './ball'
import { createWave, WAVE, type WaveBall } from './waves'

const SPAWNS = 12

function wave(number: number, random: () => number = () => 0): readonly WaveBall[] {
  return createWave(number, SPAWNS, random)
}

function energyOf(number: number): number {
  return wave(number).reduce((total, { energy }) => total + energy, 0)
}

function placesOf(number: number): number {
  return new Set(wave(number).map(({ spawn }) => spawn)).size
}

/** Which kinds of energy a wave has: whether each ball is fast, and whether it is a bundle. */
function kindsOf(number: number): string[] {
  const names = wave(number).map(({ energy, speed }) => {
    const isDischarge = speed > BALL_SPEED
    if (energy > 1) return isDischarge ? 'discharge bundle' : 'bundle'
    return isDischarge ? 'discharge' : 'simple'
  })
  return [...new Set(names)].sort()
}

describe('wave', () => {
  it('adds the kinds of energy one after another, and keeps simple energy', () => {
    expect(kindsOf(1)).toEqual(['simple'])
    expect(kindsOf(3)).toEqual(['simple'])
    expect(kindsOf(4)).toEqual(['bundle', 'simple'])
    expect(kindsOf(7)).toEqual(['bundle', 'discharge', 'simple'])
    expect(kindsOf(10)).toEqual(['bundle', 'discharge', 'discharge bundle', 'simple'])
    expect(kindsOf(60)).toEqual(['bundle', 'discharge', 'discharge bundle', 'simple'])
  })

  it('has more energy than the last one by a fixed factor', () => {
    expect(energyOf(1)).toBe(WAVE.energy)
    for (let number = WAVE.bundlesFrom; number < 60; number++) {
      expect(energyOf(number + 1) / energyOf(number)).toBeCloseTo(WAVE.growth)
    }
  })

  it('has bundles that get stronger, and a limited number of balls', () => {
    const charges = [4, 10, 20, 30, 60].map((number) => wave(number).at(-1)?.energy ?? 0)

    expect(charges).toEqual(charges.toSorted((a, b) => a - b))
    expect(wave(60)).toHaveLength(WAVE.maxSingles + WAVE.maxBundles)
  })

  it('comes in at one place first, and at all of them later', () => {
    expect([1, 3, 4, 7].map(placesOf)).toEqual([1, 1, 2, 3])
    expect(placesOf(60)).toBe(SPAWNS)
  })

  it('chooses its places by chance', () => {
    expect(new Set(wave(1, () => 0.5).map(({ spawn }) => spawn))).toEqual(new Set([6]))
    expect(new Set(wave(4, () => 0.99).map(({ spawn }) => spawn))).toEqual(new Set([11, 10]))
  })

  it('lets only one ball at a time come in at each place, and all before the next wave', () => {
    for (let number = 1; number <= 60; number++) {
      const balls = wave(number)
      const moments = balls.map(({ spawn, delay }) => `${spawn} at ${delay}`)

      expect(new Set(moments).size).toBe(balls.length)
      for (const { delay } of balls) expect(delay).toBeLessThan(WAVE.every)
    }
  })
})

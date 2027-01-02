import { describe, expect, it } from 'vitest'
import { BALL_SPEED } from './ball'
import { type EnergyKind, ORDINARY, SPECIAL } from './energy-kind'
import { createWave, WAVE, type WaveBall } from './waves'

const SPAWNS = 12

function wave(number: number, random: () => number = () => 0): readonly WaveBall[] {
  return createWave(number, SPAWNS, random)
}

function energyOf(number: number): number {
  return wave(number).reduce((total, { energy }) => total + energy, 0)
}

function placesOf(number: number, random?: () => number): number[] {
  return [...new Set(wave(number, random).map(({ spawn }) => spawn))].sort((a, b) => a - b)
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

/** The different kinds of special energy in a wave. */
function specialOf(number: number, random?: () => number): EnergyKind[] {
  return [...new Set(wave(number, random).map(({ kind }) => kind))].filter(
    (kind) => kind !== ORDINARY,
  )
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

  it('has more energy than the last one by a fixed factor, which is lower for late waves', () => {
    expect(energyOf(1)).toBe(WAVE.energy)
    for (let number = WAVE.bundlesFrom; number < 60; number++) {
      // Special energy changes how much it is.
      if (specialOf(number).length + specialOf(number + 1).length > 0) continue
      const growth = number + 1 < WAVE.lateFrom ? WAVE.growth : WAVE.lateGrowth
      expect(energyOf(number + 1) / energyOf(number)).toBeCloseTo(growth)
    }
  })

  it('has bundles that get stronger, and a limited number of balls', () => {
    const charges = [4, 10, 20, 30, 60].map((number) => wave(number).at(-1)?.energy ?? 0)

    expect(charges).toEqual(charges.toSorted((a, b) => a - b))
    expect(wave(60)).toHaveLength(WAVE.maxSingles + WAVE.maxBundles)
  })

  it.each([
    [1, [0]],
    [2, [1]],
    [12, [11]],
    [13, [0, 6]],
    [18, [5, 11]],
    [19, [0, 4, 8]],
    [22, [3, 7, 11]],
    [23, [0, 3, 6, 9]],
    [25, [2, 5, 8, 11]],
  ])('goes around clockwise: wave %i comes in at %j', (number, places) => {
    expect(placesOf(number)).toEqual(places)
    // Random numbers do not change it.
    expect(placesOf(number, () => 0.99)).toEqual(places)
  })

  it('chooses at least four places by chance after that, and all of them in the end', () => {
    expect(placesOf(26, () => 0)).toEqual([0, 1, 2, 3])
    expect(placesOf(26, () => 0.99)).toEqual([8, 9, 10, 11])
    expect(placesOf(29)).toHaveLength(4)
    expect(placesOf(30)).toHaveLength(5)
    expect(placesOf(60)).toHaveLength(SPAWNS)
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

describe('special energy', () => {
  it('comes in one new kind at a time, each in its own wave', () => {
    const kinds = Array.from({ length: 55 }, (_, index) => specialOf(index + 1))
    const first = new Map(
      kinds.flatMap((kind, index) => (kind.length > 0 ? [[index + 1, kind]] : [])),
    )

    expect([...first]).toEqual([
      [20, [SPECIAL.regenerating]],
      [25, [SPECIAL.armorPiercing]],
      [30, [SPECIAL.spark]],
      [35, [SPECIAL.shieldPiercing]],
      [40, [SPECIAL.poison]],
      [45, [SPECIAL.rust]],
      [50, [SPECIAL.respawn]],
      [52, [SPECIAL.ghost]],
      [54, [SPECIAL.jammer]],
    ])
  })

  it('comes more and more often after that, and in several kinds', () => {
    const counts = [55, 56, 57, 58, 59, 60, 61, 62, 69, 70, 71, 100].map(
      (number) => specialOf(number).length,
    )
    expect(counts).toEqual([0, 1, 0, 1, 0, 1, 2, 2, 2, 3, 3, 3])
  })

  it('is chosen by chance', () => {
    expect(specialOf(70, () => 0)).not.toEqual(specialOf(70, () => 0.99))
  })

  it('replaces half of the bundles, with as many of each kind', () => {
    const special = wave(70)
    for (const kind of specialOf(70)) {
      expect(special.filter((ball) => ball.kind === kind)).toHaveLength(WAVE.maxBundles / 6)
    }
    expect(special.every(({ energy, kind }) => energy > 1 || kind === ORDINARY)).toBe(true)
  })

  it('has about the energy of an ordinary bundle, but much less if it ignores armor', () => {
    function shareOf(number: number): number {
      const balls = wave(number)
      const [special, ordinary] = [true, false].map((isSpecial) =>
        balls.find(({ energy, kind }) => energy > 1 && (kind !== ORDINARY) === isSpecial),
      )
      return (special?.energy ?? 0) / (ordinary?.energy ?? 1)
    }

    expect(shareOf(30)).toBeCloseTo(1)
    expect(shareOf(35)).toBeCloseTo(SPECIAL.shieldPiercing.strength)
    expect(shareOf(25)).toBeCloseTo(1 / 25)
  })
})

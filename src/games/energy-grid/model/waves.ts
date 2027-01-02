// What a wave of Survival Mode contains. This only depends on its number and on random numbers.

import { BALL_SPEED } from './ball'

/** All values to balance the waves with. */
export const WAVE = {
  /** The seconds from one wave to the next. */
  every: 12,
  /** The energy of the first wave. */
  energy: 8,
  /** How many times as much energy each wave has as the one before. */
  growth: 1.35,
  /** From this wave on, the places are random. Before it, they go around, see `ROUNDS`. */
  randomFrom: 26,
  /** How many random places there are at first, and after how many waves there is one more. */
  randomPlaces: 4,
  placeEvery: 4,
  /** The first waves with each kind of energy, besides simple energy, which is in all of them. */
  bundlesFrom: 4,
  dischargesFrom: 7,
  dischargeBundlesFrom: 10,
  /** Once there are discharges, one of this many balls is one. */
  dischargeShare: 3,
  /** How many times as fast as an ordinary ball a discharge flies, as from a cannon. */
  dischargeSpeed: 3,
  /** The part of the energy that is in balls with a charge of 1, once there are bundles. */
  singleShare: 0.25,
  /** The most balls with a charge of 1, and the most bundles. Above, the bundles get stronger. */
  maxSingles: 8,
  maxBundles: 12,
  /** The seconds between two balls that come in at the same place. */
  gap: 0.5,
}

/**
 * How many places the waves come in at from a wave on, evenly distributed around the board. Each
 * wave moves on by one place, so a round ends once they were everywhere.
 */
const ROUNDS = [
  { from: 1, places: 1 },
  { from: 13, places: 2 },
  { from: 19, places: 3 },
  { from: 23, places: 4 },
] as const

/** A ball of a wave, before it comes in. */
export interface WaveBall {
  /** The index of the spawn point. */
  readonly spawn: number
  /** The seconds after the start of the wave. */
  readonly delay: number
  readonly energy: number
  /** In paths per second. */
  readonly speed: number
}

/**
 * The balls of a wave. The first wave has the number 1. The spawn points are counted clockwise.
 * Late waves choose theirs with random numbers from 0 to below 1.
 */
export function createWave(
  number: number,
  spawnCount: number,
  random: () => number,
): readonly WaveBall[] {
  const energy = WAVE.energy * WAVE.growth ** (number - 1)
  const hasBundles = number >= WAVE.bundlesFrom
  const singles = hasBundles
    ? Math.min(WAVE.maxSingles, Math.round(energy * WAVE.singleShare))
    : Math.round(energy)
  const bundles = hasBundles ? chargesOf(energy - singles) : []
  const spawns = placesOf(number, spawnCount, random)
  return [
    ...withSpeeds(Array<number>(singles).fill(1), number >= WAVE.dischargesFrom),
    ...withSpeeds(bundles, number >= WAVE.dischargeBundlesFrom),
  ].map((ball, index) => ({
    ...ball,
    spawn: spawns[index % spawns.length] ?? 0,
    delay: Math.floor(index / spawns.length) * WAVE.gap,
  }))
}

/** The indexes of the spawn points where a wave comes in. */
function placesOf(number: number, spawnCount: number, random: () => number): number[] {
  const round = ROUNDS.findLast(({ from }) => number >= from)
  if (round === undefined || number >= WAVE.randomFrom) {
    const more = Math.floor((number - WAVE.randomFrom) / WAVE.placeEvery)
    return choose(Math.min(spawnCount, WAVE.randomPlaces + more), spawnCount, random)
  }
  const { from, places } = round
  const first = number - from
  return Array.from({ length: places }, (_, index) => first + (index * spawnCount) / places)
}

/** Splits the energy into equal bundles. With more energy, there are more and stronger ones. */
function chargesOf(energy: number): number[] {
  const count = Math.min(WAVE.maxBundles, Math.round(Math.sqrt(energy)))
  return Array<number>(count).fill(energy / count)
}

function withSpeeds(charges: readonly number[], hasDischarges: boolean) {
  return charges.map((energy, index) => {
    const isDischarge = hasDischarges && index % WAVE.dischargeShare === 0
    return { energy, speed: isDischarge ? BALL_SPEED * WAVE.dischargeSpeed : BALL_SPEED }
  })
}

/** Some of the numbers from 0 to below the total, each at most once. */
function choose(count: number, total: number, random: () => number): number[] {
  const left = Array.from({ length: total }, (_, index) => index)
  return Array.from({ length: count }, () =>
    left.splice(Math.floor(random() * left.length), 1),
  ).flat()
}

// What a wave of Survival Mode contains. This only depends on its number and on random numbers.

import { BALL_SPEED } from './ball'

/** All values to balance the waves with. */
export const WAVE = {
  /** The seconds from one wave to the next, and until the first one. */
  every: 15,
  /** The energy of the first wave. */
  energy: 5,
  /** How many times as much energy each wave has as the one before. */
  growth: 1.2,
  /** A wave comes in at one more place after this many waves. */
  placeEvery: 3,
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
  gap: 1,
}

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
 * The balls of a wave. The first wave has the number 1. Each wave comes in at other spawn points,
 * which are chosen with random numbers from 0 to below 1.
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
  const places = Math.min(spawnCount, 1 + Math.floor((number - 1) / WAVE.placeEvery))
  const spawns = choose(places, spawnCount, random)
  return [
    ...withSpeeds(Array<number>(singles).fill(1), number >= WAVE.dischargesFrom),
    ...withSpeeds(bundles, number >= WAVE.dischargeBundlesFrom),
  ].map((ball, index) => ({
    ...ball,
    spawn: spawns[index % places] ?? 0,
    delay: Math.floor(index / places) * WAVE.gap,
  }))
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

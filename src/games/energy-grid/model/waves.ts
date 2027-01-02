// What a wave of Survival Mode contains. This only depends on its number and on random numbers.

import { BALL_SPEED } from './ball'
import { type EnergyKind, ORDINARY, SPECIAL } from './energy-kind'

/** All values to balance the waves with. */
export const WAVE = {
  /** The seconds from one wave to the next. */
  every: 12,
  /** The energy of the first wave. */
  energy: 8,
  /** How many times as much energy each wave has as the one before, and from `lateFrom` on. */
  growth: 1.35,
  lateGrowth: 1.2,
  lateFrom: 13,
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
  /** In a special wave, one of this many bundles is special energy. */
  specialShare: 2,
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

/** The first wave with each kind of special energy, which has only this one. */
const FIRST_SPECIAL: ReadonlyMap<number, EnergyKind> = new Map<number, EnergyKind>([
  [20, SPECIAL.regenerating],
  [25, SPECIAL.armorPiercing],
  [30, SPECIAL.spark],
  [35, SPECIAL.shieldPiercing],
  [40, SPECIAL.poison],
  [45, SPECIAL.rust],
  [50, SPECIAL.respawn],
  [52, SPECIAL.ghost],
  [54, SPECIAL.jammer],
])

/** After that, the kinds are random. From a wave on, one of so many waves has so many kinds. */
const RANDOM_SPECIAL = [
  { from: 56, every: 2, kinds: 1 },
  { from: 61, every: 1, kinds: 2 },
  { from: 70, every: 1, kinds: 3 },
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
  readonly kind: EnergyKind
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
  const energy = energyOf(number)
  const hasBundles = number >= WAVE.bundlesFrom
  const singles = hasBundles
    ? Math.min(WAVE.maxSingles, Math.round(energy * WAVE.singleShare))
    : Math.round(energy)
  const bundles = hasBundles ? chargesOf(energy - singles) : []
  const spawns = placesOf(number, spawnCount, random)
  const special = specialOf(number, random)
  return [
    ...withSpeeds(Array<number>(singles).fill(1), number >= WAVE.dischargesFrom).map((ball) => ({
      ...ball,
      kind: ORDINARY,
    })),
    ...withSpeeds(bundles, number >= WAVE.dischargeBundlesFrom).map(({ energy, speed }, index) => {
      const kind = kindOfBundle(index, special)
      return { energy: energy * strengthOf(kind, number), speed, kind }
    }),
  ].map((ball, index) => ({
    ...ball,
    spawn: spawns[index % spawns.length] ?? 0,
    delay: Math.floor(index / spawns.length) * WAVE.gap,
  }))
}

/** The energy of a wave without special energy. */
function energyOf(number: number): number {
  const late = Math.max(0, number - WAVE.lateFrom + 1)
  return WAVE.energy * WAVE.growth ** (number - 1 - late) * WAVE.lateGrowth ** late
}

/**
 * How many times the energy of an ordinary bundle one of this kind has. Nodes get more armor the
 * longer a run lasts, so without armor, the same energy would do more and more harm.
 */
function strengthOf({ strength, ignoresArmor }: EnergyKind, number: number): number {
  return ignoresArmor ? strength / number : strength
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

/** The kinds of special energy that a wave has. Empty for an ordinary wave. */
function specialOf(number: number, random: () => number): readonly EnergyKind[] {
  const first = FIRST_SPECIAL.get(number)
  if (first) return [first]
  const rule = RANDOM_SPECIAL.findLast(({ from }) => number >= from)
  if (!rule || (number - rule.from) % rule.every > 0) return []
  const all = Object.values(SPECIAL)
  return choose(rule.kinds, all.length, random).flatMap((index) => all[index] ?? [])
}

/** The special bundles are spread evenly, and have the kinds in turn. */
function kindOfBundle(index: number, special: readonly EnergyKind[]): EnergyKind {
  if (index % WAVE.specialShare > 0) return ORDINARY
  return special[(index / WAVE.specialShare) % special.length] ?? ORDINARY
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

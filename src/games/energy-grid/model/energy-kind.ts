// The kinds of energy that waves bring. A kind says what is different about its balls, so balls and
// nodes do not need to know which kinds there are.

export interface EnergyKind {
  /** Whether it and the balls of other players cancel each other out on a path. */
  readonly meetsBalls: boolean
  /** Whether the armor of a node has no effect on it. */
  readonly ignoresArmor: boolean
  /** Whether shield nodes and the shield that a player casts have no effect on it. */
  readonly ignoresShields: boolean
  /** What it gains per second, as a share of the charge that it came in with. */
  readonly growth: number
  /** How many times the energy of an ordinary bundle one of it has, see `createWave`. */
  readonly strength: number
  /** How many times its energy it counts as collected once it is destroyed. */
  readonly worth: number
  /** What happens once it is used up, see `aftermath.ts`. */
  readonly aftermath: 'blast' | 'poison' | 'rust' | 'respawn' | 'jam' | null
}

/** The energy of players, and most energy of waves. */
export const ORDINARY: EnergyKind = {
  meetsBalls: true,
  ignoresArmor: false,
  ignoresShields: false,
  growth: 0,
  strength: 1,
  worth: 1,
  aftermath: null,
}

/** Special energy is worth more, so that special waves also buy power-ups faster. */
const BASE: EnergyKind = { ...ORDINARY, worth: 3 }

/** The kinds that only some waves bring. */
export const SPECIAL = {
  regenerating: { ...BASE, growth: 0.1 },
  // Worth more, as it has much less energy than the other kinds.
  armorPiercing: { ...BASE, ignoresArmor: true, worth: 100 },
  spark: { ...BASE, aftermath: 'blast' },
  shieldPiercing: { ...BASE, ignoresShields: true, strength: 1.3 },
  poison: { ...BASE, aftermath: 'poison' },
  rust: { ...BASE, aftermath: 'rust' },
  respawn: { ...BASE, aftermath: 'respawn' },
  ghost: { ...BASE, meetsBalls: false, strength: 1.3 },
  jammer: { ...BASE, aftermath: 'jam' },
} as const satisfies Record<string, EnergyKind>

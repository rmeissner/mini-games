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
}

/** The energy of players, and most energy of waves. */
export const ORDINARY: EnergyKind = {
  meetsBalls: true,
  ignoresArmor: false,
  ignoresShields: false,
  growth: 0,
}

/** The kinds that only some waves bring. */
export const SPECIAL = {
  regenerating: { ...ORDINARY, growth: 0.05 },
  armorPiercing: { ...ORDINARY, ignoresArmor: true },
  shieldPiercing: { ...ORDINARY, ignoresShields: true },
  ghost: { ...ORDINARY, meetsBalls: false },
} as const satisfies Record<string, EnergyKind>

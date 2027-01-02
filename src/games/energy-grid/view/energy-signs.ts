// How each kind of energy is shown: its name, what it does, its sign, and its color.

import { type EnergyKind, SPECIAL } from '../model/energy-kind'

export interface EnergySign {
  readonly name: string
  readonly description: string
  /** As in signs.ts. */
  readonly path: string
  /** The variable in theme.css. */
  readonly color: string
}

export const ORDINARY_SIGN: EnergySign = {
  name: 'Ordinary',
  description: 'No special effect',
  // A plain ball, as on the board.
  path: '',
  color: '--energy-grid-waves',
}

/** Ordinary energy has none, as its balls have no sign on the board. */
export const ENERGY_SIGNS: ReadonlyMap<EnergyKind, EnergySign> = new Map<EnergyKind, EnergySign>([
  [
    SPECIAL.regenerating,
    {
      name: 'Regenerating',
      description: 'Grows on its way',
      // A plus.
      path: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z',
      color: '--energy-grid-regenerating',
    },
  ],
  [
    SPECIAL.armorPiercing,
    {
      name: 'Armor piercing',
      description: 'Ignores armor',
      // An arrow to the right.
      path: 'M1 9h11V3l11 9-11 9v-6H1Z',
      color: '--energy-grid-armor-piercing',
    },
  ],
  [
    SPECIAL.spark,
    {
      name: 'Spark',
      description: 'Explodes, which hits your balls and towers nearby',
      // A star with eight points.
      path: 'M12 0l2.5 7.5L20 4l-3.5 5.5L24 12l-7.5 2.5L20 20l-5.5-3.5L12 24l-2.5-7.5L4 20l3.5-5.5L0 12l7.5-2.5L4 4l5.5 3.5Z',
      color: '--energy-grid-spark',
    },
  ],
  [
    SPECIAL.shieldPiercing,
    {
      name: 'Shield piercing',
      description: 'Ignores shields',
      // A shield that is split in two.
      path: 'M10 2 2 5v6c0 5.5 3 9.5 8 11.5ZM14 2l8 3v6c0 5.5-3 9.5-8 11.5Z',
      color: '--energy-grid-shield-piercing',
    },
  ],
  [
    SPECIAL.poison,
    {
      name: 'Poison',
      description: 'The ball or tower that it hits keeps losing energy',
      // A drop.
      path: 'M12 1c4 6 8 9.5 8 14a8 8 0 0 1-16 0c0-4.5 4-8 8-14Z',
      color: '--energy-grid-poison',
    },
  ],
  [
    SPECIAL.rust,
    {
      name: 'Rust',
      description: 'The tower that it hits loses a level',
      // An arrow down, as it takes a level.
      path: 'M9 1h6v11h6L12 23 3 12h6Z',
      color: '--energy-grid-rust',
    },
  ],
  [
    SPECIAL.respawn,
    {
      name: 'Respawn',
      description: 'Comes back once, from a neutral tower',
      // An arrow in a circle.
      path: 'M12 3a10 10 0 1 0 10 10h-4a6 6 0 1 1-6-6v4l7-6-7-6Z',
      color: '--energy-grid-respawn',
    },
  ],
  [
    SPECIAL.ghost,
    {
      name: 'Ghost',
      description: 'Passes through your balls',
      // A ghost with two eyes.
      path: 'M12 1a9 9 0 0 0-9 9v13l4.5-3.5L12 23l4.5-3.5L21 23V10a9 9 0 0 0-9-9ZM8.5 8a2 2 0 1 1 0 4 2 2 0 1 1 0-4ZM15.5 8a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z',
      color: '--energy-grid-ghost',
    },
  ],
  [
    SPECIAL.jammer,
    {
      name: 'Jammer',
      description: 'Stops the tower that it hits for a moment',
      // Two bars, as it stops a tower.
      path: 'M4 2h6v20H4ZM14 2h6v20h-6Z',
      color: '--energy-grid-jammer',
    },
  ],
])

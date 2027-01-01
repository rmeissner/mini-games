// How each type that a node can become is shown: its sign, its name and what it does. The pop-up
// and the board draw the same sign.

import type { NodeKind } from '../model/level'

interface Sign {
  readonly name: string
  readonly description: string
  /** SVG path data of a filled shape in a box of 24 by 24, simple enough to be read when small. */
  readonly path: string
}

export const SIGNS: Readonly<Record<Exclude<NodeKind, 'basic'>, Sign>> = {
  defense: {
    name: 'Defense',
    description: 'Takes less damage',
    // A shield.
    path: 'M12 1 22 5v6c0 6-4 10-10 12C6 21 2 17 2 11V5Z',
  },
  cannon: {
    name: 'Cannon',
    description: 'Fast discharges, no armor',
    // A head of an arrow.
    path: 'M2 2 23 12 2 22 7 12Z',
  },
  shield: {
    name: 'Shield',
    description: 'Blocks or weakens balls. Half production',
    // A tower inside a ring.
    path: 'M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22Zm0 3.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 1 1 0-15ZM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z',
  },
  link: {
    name: 'Link',
    description: 'Boosts a neighbor, no armor',
    // Two joined rings.
    path: 'M8 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 1 0 0-15Zm0 3.5a4 4 0 1 1 0 8 4 4 0 1 1 0-8ZM16 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 1 0 0-15Zm0 3.5a4 4 0 1 1 0 8 4 4 0 1 1 0-8Z',
  },
}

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
}

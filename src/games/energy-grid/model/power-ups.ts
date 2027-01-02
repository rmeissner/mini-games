// The power-ups of Survival Mode: what they change, what they cost, and how they are bought. They
// are bought between the runs with the collected energy, and are kept.

import type { Grid, NodeKind, NodeType, ShieldType } from './map'
import { SHIELD } from './shield'

interface PowerUp {
  /** How much each one adds. What this means depends on the power-up, see `withPowerUps`. */
  readonly step: number
  /** How many of it can be bought. */
  readonly limit: number
  /** What the first one costs. */
  readonly price: number
}

const UNLIMITED = Number.POSITIVE_INFINITY

export const POWER_UPS = {
  capacity: { step: 0.1, limit: UNLIMITED, price: 500 },
  production: { step: 0.1, limit: UNLIMITED, price: 500 },
  sending: { step: 0.1, limit: UNLIMITED, price: 500 },
  kept: { step: 0.05, limit: 10, price: 500 },
  upgradeCost: { step: 0.05, limit: 10, price: 1000 },
  armor: { step: 0.1, limit: UNLIMITED, price: 1000 },
  ballSpeed: { step: 0.2, limit: 10, price: 500 },
  dischargeSpeed: { step: 0.2, limit: 5, price: 500 },
  shieldLevel: { step: 1, limit: UNLIMITED, price: 1000 },
  linkBoost: { step: 0.1, limit: UNLIMITED, price: 1000 },
  // Even with all of these, your shield protects for only a third of the time.
  castLasts: { step: 1, limit: 10, price: 500 },
  castEvery: { step: 3, limit: 5, price: 500 },
  castLevel: { step: 1, limit: 4, price: 1000 },
} as const satisfies Record<string, PowerUp>

export type PowerUpId = keyof typeof POWER_UPS

export const POWER_UP_IDS = Object.keys(POWER_UPS) as readonly PowerUpId[]

/**
 * How prices rise with the number of power-ups of a kind. Not by a factor each time, as they would
 * soon be too high for what a run brings in.
 */
const PRICE = { step: 3, power: 3 }

/** How many of each power-up you have. */
export type PowerUps = Readonly<Record<PowerUpId, number>>

export const NO_POWER_UPS: PowerUps = {
  capacity: 0,
  production: 0,
  sending: 0,
  kept: 0,
  upgradeCost: 0,
  armor: 0,
  ballSpeed: 0,
  dischargeSpeed: 0,
  shieldLevel: 0,
  linkBoost: 0,
  castLasts: 0,
  castEvery: 0,
  castLevel: 0,
}

/** What stays from run to run. */
export interface Savings {
  /** The energy that you have collected and not spent yet. */
  readonly energy: number
  readonly powerUps: PowerUps
}

/** What the next power-up of this kind costs, or null if its limit is reached. */
export function priceOf(powerUps: PowerUps, id: PowerUpId): number | null {
  const count = powerUps[id]
  return count < POWER_UPS[id].limit ? priceAfter(id, count) : null
}

/** What a power-up costs if you have this many of its kind. */
function priceAfter(id: PowerUpId, count: number): number {
  return Math.round(POWER_UPS[id].price * (1 + count / PRICE.step) ** PRICE.power)
}

/** The savings after buying a power-up. They stay the same if that is not possible. */
export function buyPowerUp(savings: Savings, id: PowerUpId): Savings {
  const { energy, powerUps } = savings
  const price = priceOf(powerUps, id)
  if (price === null || price > energy) return savings
  return { energy: energy - price, powerUps: { ...powerUps, [id]: powerUps[id] + 1 } }
}

/** The savings without any power-ups, but with all the energy that they cost. */
export function returnPowerUps({ energy, powerUps }: Savings): Savings {
  let returned = energy
  for (const id of POWER_UP_IDS) {
    for (let count = 0; count < powerUps[id]; count++) returned += priceAfter(id, count)
  }
  return { energy: returned, powerUps: NO_POWER_UPS }
}

/** The grid with the values that the power-ups give to its nodes and to your shield. */
export function withPowerUps(grid: Grid, powerUps: PowerUps): Grid {
  return {
    ...grid,
    nodes: grid.nodes.map((node) => ({ ...node, type: improve(node.type, powerUps) })),
    shield: improveShield(grid.shield ?? SHIELD, powerUps),
  }
}

function improve(type: NodeType, powerUps: PowerUps): NodeType {
  const capacity = 1 + bonusOf(powerUps, 'capacity')
  return {
    ...type,
    capacity: type.capacity * capacity,
    production: type.production * (1 + bonusOf(powerUps, 'production')),
    sending: type.sending * (1 + bonusOf(powerUps, 'sending')),
    kept: type.kept + bonusOf(powerUps, 'kept'),
    // It is a share of the capacity, but more capacity should not make upgrades more expensive.
    upgradeCost: (type.upgradeCost * (1 - bonusOf(powerUps, 'upgradeCost'))) / capacity,
    ...improveKind(type, powerUps),
    choices: type.choices.map((choice) => improve(choice, powerUps)),
  }
}

/** The values that only nodes of this kind get. */
function improveKind(type: NodeType, powerUps: PowerUps): Partial<NodeType> {
  const changes: Partial<Record<NodeKind, Partial<NodeType>>> = {
    defense: { armor: strongerArmor(type.armor, 1 + bonusOf(powerUps, 'armor')) },
    cannon: {
      ballSpeed: type.ballSpeed * (1 + bonusOf(powerUps, 'ballSpeed')),
      dischargeSpeed: type.dischargeSpeed * (1 + bonusOf(powerUps, 'dischargeSpeed')),
    },
    shield: { shieldBonus: type.shieldBonus + bonusOf(powerUps, 'shieldLevel') },
    link: { linkBoost: type.linkBoost * (1 + bonusOf(powerUps, 'linkBoost')) },
  }
  return changes[type.kind] ?? {}
}

/**
 * Armor is the share of the damage that a level takes off, which has to stay below 1. So this
 * multiplies how much more a node holds off with each level instead.
 */
function strongerArmor(armor: number, factor: number): number {
  const more = armor / (1 - armor)
  return 1 - 1 / (1 + more * factor)
}

function improveShield({ level, lasts, every }: ShieldType, powerUps: PowerUps): ShieldType {
  return {
    level: level - bonusOf(powerUps, 'castLevel'),
    lasts: lasts + bonusOf(powerUps, 'castLasts'),
    every: every - bonusOf(powerUps, 'castEvery'),
  }
}

/** What all power-ups of this kind add together. */
function bonusOf(powerUps: PowerUps, id: PowerUpId): number {
  return powerUps[id] * POWER_UPS[id].step
}

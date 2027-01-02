// What a map is, and the diamond.

/** Players are numbered, so the rules work for any number of them. */
export type Player = number

export const YOU: Player = 0
export const COMPUTER: Player = 1

/** What a node is, e.g. to show its sign and name. Nodes without a choice stay basic. */
export type NodeKind = 'basic' | 'defense' | 'cannon' | 'shield' | 'link'

/** What can differ between kinds of nodes. */
export interface NodeType {
  readonly kind: NodeKind
  /** The most energy the node holds at level 1. */
  readonly capacity: number
  /** The energy per second that the node produces while it is owned, at level 1. */
  readonly production: number
  /** The most energy per second that it can send, at level 1. */
  readonly sending: number
  /** The share of the capacity that it keeps when it is captured. */
  readonly kept: number
  readonly maxLevel: number
  /** The share of the capacity that an upgrade needs and uses up. */
  readonly upgradeCost: number
  /** The share of the level 1 production and sending that each further level adds. */
  readonly boost: number
  /** The share of the damage that is left which each further level takes off. */
  readonly armor: number
  /** How many times as fast as an ordinary ball a discharge flies. */
  readonly dischargeSpeed: number
  /**
   * Whether it divides the damage by its level, and takes the energy of others' balls with a charge
   * of up to its level as its own.
   */
  readonly shield: boolean
  /** Whether it can be linked to a node next to it, to make that one stronger. */
  readonly link: boolean
  /** What it can become with the first upgrade. Empty if it stays as it is. */
  readonly choices: readonly NodeType[]
}

/** A node as it is at the start of a game. */
export interface MapNode {
  /** The place on the board, from the top left. A column can be between two others. */
  readonly column: number
  readonly row: number
  /** A player who loses their main node has lost. */
  readonly main: boolean
  readonly type: NodeType
  /** null for a neutral node. */
  readonly owner: Player | null
  readonly energy: number
}

/** Connects two nodes, given by their index. Energy can travel in both directions. */
export type Path = readonly [number, number]

/** A node that loses paths while it is owned. Each new owner gets other ones, by chance. */
export interface Switch {
  readonly node: number
  /** Its neighbors on each side of the board. Only the path to one of each side stays open. */
  readonly sides: readonly (readonly number[])[]
}

export interface Grid {
  readonly nodes: readonly MapNode[]
  readonly paths: readonly Path[]
  readonly switch?: Switch
}

/** A grid that can be chosen to play on. */
export interface GameMap extends Grid {
  /** Names it in its address and for its best times, so it must not change. */
  readonly id: string
  readonly name: string
}

/**
 * The types that a node of the base type can become, the default first. They keep its values, as
 * outer and center nodes differ, and cannot change again.
 */
export function choicesOf(base: NodeType): readonly NodeType[] {
  const chosen: NodeType = { ...base, choices: [] }
  return [
    { ...chosen, kind: 'defense' },
    { ...chosen, kind: 'cannon', armor: 0, dischargeSpeed: 3 },
    { ...chosen, kind: 'shield', armor: 0, production: base.production / 2, shield: true },
    { ...chosen, kind: 'link', armor: 0, link: true },
  ]
}

/** What all types have in common. */
const COMMON: Omit<NodeType, 'capacity' | 'production'> = {
  kind: 'basic',
  sending: 2,
  kept: 0.5,
  maxLevel: 5,
  upgradeCost: 1,
  boost: 1,
  armor: 0.2,
  dischargeSpeed: 1,
  shield: false,
  link: false,
  choices: [],
}

function withChoices(base: NodeType): NodeType {
  return { ...base, choices: choicesOf(base) }
}

const MAIN: NodeType = { ...COMMON, capacity: 30, production: 2, upgradeCost: 0.5 }
const OUTER = withChoices({ ...COMMON, capacity: 10, production: 1 })
const CENTER = withChoices({ ...COMMON, capacity: 20, production: 2 })

function mainNode(column: number, row: number, owner: Player): MapNode {
  return { column, row, main: true, type: MAIN, owner, energy: 10 }
}

function outerNode(column: number, row: number): MapNode {
  return { column, row, main: false, type: OUTER, owner: null, energy: 5 }
}

function centerNode(column: number, row: number): MapNode {
  return { column, row, main: false, type: CENTER, owner: null, energy: 10 }
}

/** You can reach three nodes from the start, and the computer only one. */
const INTRO: GameMap = {
  id: 'intro',
  name: 'Intro',
  nodes: [
    mainNode(1, 0, COMPUTER), // 0
    outerNode(1, 1), // 1
    outerNode(0.5, 2), // 2
    outerNode(1.5, 2), // 3
    outerNode(0, 3), // 4
    outerNode(1, 3), // 5
    outerNode(2, 3), // 6
    mainNode(1, 4, YOU), // 7
  ],
  paths: [
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 4],
    [2, 5],
    [3, 5],
    [3, 6],
    [4, 7],
    [5, 7],
    [6, 7],
  ],
}

export const DIAMOND: GameMap = {
  id: 'diamond',
  name: 'The diamond',
  nodes: [
    mainNode(1, 0, COMPUTER), // 0
    outerNode(0.5, 1), // 1
    outerNode(1.5, 1), // 2
    outerNode(0, 2), // 3
    centerNode(1, 2), // 4
    outerNode(2, 2), // 5
    outerNode(0.5, 3), // 6
    outerNode(1.5, 3), // 7
    mainNode(1, 4, YOU), // 8
  ],
  paths: [
    [0, 1],
    [0, 2],
    [1, 3],
    [1, 4],
    [2, 4],
    [2, 5],
    [3, 6],
    [4, 6],
    [4, 7],
    [5, 7],
    [6, 8],
    [7, 8],
  ],
}

/**
 * The diamond with a switch as its center. The way around it is needed: in simulated games on maps
 * without one, there often was no winner.
 */
const SWITCH: GameMap = {
  ...DIAMOND,
  id: 'switch',
  name: 'The switch',
  switch: {
    node: 4,
    sides: [
      [1, 2],
      [6, 7],
    ],
  },
}

/** All maps, in the order in which they are offered. */
export const MAPS: readonly GameMap[] = [INTRO, DIAMOND, SWITCH]

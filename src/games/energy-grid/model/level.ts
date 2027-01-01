// What a level is, and Level 1.

/** Players are numbered, so the rules work for any number of them. */
export type Player = number

export const YOU: Player = 0
export const COMPUTER: Player = 1

/** What can differ between kinds of nodes. */
export interface NodeType {
  /** The most energy the node holds at level 1. */
  readonly capacity: number
  /** The energy per second that the node produces while it is owned, at level 1. */
  readonly production: number
  /** The most energy per second that it can send, at level 1. */
  readonly sending: number
  /** The share of the capacity that it keeps when it is captured. */
  readonly kept: number
  readonly maxLevel: number
  /** The share of the capacity that an upgrade uses up. */
  readonly upgradeCost: number
  /** The share of the level 1 production and sending that each further level adds. */
  readonly boost: number
  /** The share of the damage that is left which each further level takes off. */
  readonly armor: number
}

/** A node as it is at the start of a level. */
export interface LevelNode {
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

export interface Level {
  readonly nodes: readonly LevelNode[]
  readonly paths: readonly Path[]
}

/** What all types of Level 1 have in common. */
const COMMON = { sending: 2, kept: 0.5, maxLevel: 5, upgradeCost: 1, boost: 1, armor: 0.2 }

const MAIN: NodeType = { ...COMMON, capacity: 30, production: 2, upgradeCost: 0.5 }
const OUTER: NodeType = { ...COMMON, capacity: 10, production: 1 }
const CENTER: NodeType = { ...COMMON, capacity: 20, production: 2 }

function mainNode(column: number, row: number, owner: Player): LevelNode {
  return { column, row, main: true, type: MAIN, owner, energy: 15 }
}

function outerNode(column: number, row: number): LevelNode {
  return { column, row, main: false, type: OUTER, owner: null, energy: 5 }
}

function centerNode(column: number, row: number): LevelNode {
  return { column, row, main: false, type: CENTER, owner: null, energy: 10 }
}

export const LEVEL_1: Level = {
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

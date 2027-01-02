// What a map is, and the diamond.

/** Players are numbered, so the rules work for any number of them. */
export type Player = number

export const YOU: Player = 0
export const COMPUTER: Player = 1
export const SECOND_COMPUTER: Player = 2
/** Without a node on a map, a computer does nothing there. */
export const COMPUTERS: readonly Player[] = [COMPUTER, SECOND_COMPUTER]
/** Who the energy of the waves belongs to. They never own a node. */
export const WAVES: Player = 3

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
  /** How many times as fast as usual its ordinary balls fly. */
  readonly ballSpeed: number
  /** How many times as fast as an ordinary ball of a node without power-ups a discharge flies. */
  readonly dischargeSpeed: number
  /**
   * Whether it divides the damage by its level, and takes the energy of others' balls with a charge
   * of up to its level as its own.
   */
  readonly shield: boolean
  /** How many levels higher than its own its shield counts. */
  readonly shieldBonus: number
  /** Whether it can be linked to a node next to it, to make that one stronger. */
  readonly link: boolean
  /** How much each of its levels above 1 adds to the strength of the node that it is linked to. */
  readonly linkBoost: number
  /** What it can become with the first upgrade. Empty if it stays as it is. */
  readonly choices: readonly NodeType[]
}

/** The values of the shield that a player can cast on a node, see `Shield`. */
export interface ShieldType {
  /** The level that the main node needs. */
  readonly level: number
  /** How long a shield lasts, in seconds. */
  readonly lasts: number
  /** The seconds from one cast to the next. */
  readonly every: number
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

/** A place outside of the grid, where waves come in. It is no node, and nobody can send to it. */
export interface SpawnPoint {
  /** As in a node. It can be outside of the board. */
  readonly column: number
  readonly row: number
  /** The index of the node that it leads to. */
  readonly node: number
}

export interface Grid {
  readonly nodes: readonly MapNode[]
  readonly paths: readonly Path[]
  readonly switch?: Switch
  /** With these, you play against waves instead of computers, and the game ends once you lose. */
  readonly spawns?: readonly SpawnPoint[]
  /** Only if the shield that players can cast differs from `SHIELD`. */
  readonly shield?: ShieldType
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
  ballSpeed: 1,
  dischargeSpeed: 1,
  shield: false,
  shieldBonus: 0,
  link: false,
  linkBoost: 1,
  choices: [],
}

function withChoices(base: NodeType): NodeType {
  return { ...base, choices: choicesOf(base) }
}

const MAIN: NodeType = { ...COMMON, capacity: 30, production: 2, upgradeCost: 0.5 }
const OUTER = withChoices({ ...COMMON, capacity: 10, production: 1 })
const CENTER = withChoices({ ...COMMON, capacity: 20, production: 2 })

export function mainNode(column: number, row: number, owner: Player): MapNode {
  return { column, row, main: true, type: MAIN, owner, energy: 10 }
}

export function outerNode(column: number, row: number): MapNode {
  return { column, row, main: false, type: OUTER, owner: null, energy: 5 }
}

export function centerNode(column: number, row: number): MapNode {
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

/**
 * You against two computers, who also fight each other. The map looks the same from each main node:
 * two nodes next to it, each of which leads to another player, and all of these around the center.
 *
 * A computer takes the first node if several are equally easy to take. So the nodes that lead to the
 * next player come first, as both others would else attack the same player.
 */
const THREE_WAY: GameMap = {
  id: 'three-way',
  name: '3 way',
  nodes: [
    mainNode(0, 0, COMPUTER), // 0
    mainNode(2, 0, SECOND_COMPUTER), // 1
    outerNode(0.5, 1), // 2, from 0 to 1
    outerNode(2, 2), // 3, from 1 to 9
    outerNode(0.5, 3), // 4, from 9 to 0
    centerNode(1, 2), // 5
    outerNode(0, 2), // 6, from 0 to 9
    outerNode(1.5, 1), // 7, from 1 to 0
    outerNode(1.5, 3), // 8, from 9 to 1
    mainNode(1, 4, YOU), // 9
  ],
  paths: [
    [0, 2],
    [0, 6],
    [1, 3],
    [1, 7],
    [4, 9],
    [8, 9],
    [2, 7],
    [3, 8],
    [4, 6],
    [2, 5],
    [3, 5],
    [4, 5],
    [5, 6],
    [5, 7],
    [5, 8],
  ],
}

/** All maps, in the order in which they are offered. */
export const MAPS: readonly GameMap[] = [INTRO, DIAMOND, SWITCH, THREE_WAY]

// The grid of Survival Mode: a hexagon with your main node in the middle. The waves come in from
// outside, at the nodes of its border.

import {
  type GameMap,
  type MapNode,
  mainNode,
  type NodeType,
  outerNode,
  type Path,
  type SpawnPoint,
  YOU,
} from './map'

/** The number of nodes in each row, from the top. */
const ROWS = [3, 4, 5, 4, 3]

const MIDDLE = 2

/** The distance of the border from the middle, in rows. */
const RADIUS = 2

/** The distance of the spawn points from the middle, so that the way to the border is a full path. */
const SPAWN_RADIUS = RADIUS + 1

function createSurvivalMap(): GameMap {
  const nodes = ROWS.flatMap((length, row) =>
    Array.from({ length }, (_, place) => nodeAt(MIDDLE + place - (length - 1) / 2, row)),
  )
  const paths = nodes.flatMap((a, from) =>
    nodes.flatMap((b, to): Path[] => (from < to && areNeighbors(a, b) ? [[from, to]] : [])),
  )
  const spawns = nodes
    .flatMap((node, index) => (isBorder(node) ? [spawnNextTo(node, index)] : []))
    .sort((a, b) => clockwiseFromTop(a) - clockwiseFromTop(b))
  return { id: 'survival', name: 'Survival Mode', nodes, paths, spawns }
}

function nodeAt(column: number, row: number): MapNode {
  const isMiddle = column === MIDDLE && row === MIDDLE
  const node = isMiddle ? mainNode(column, row, YOU) : outerNode(column, row)
  return { ...node, type: withoutLevelCap(node.type) }
}

function withoutLevelCap(type: NodeType): NodeType {
  return { ...type, maxLevel: Infinity, choices: type.choices.map(withoutLevelCap) }
}

/** Next to each other in a row, or half a column apart in the rows above and below. */
function areNeighbors(a: MapNode, b: MapNode): boolean {
  const columns = Math.abs(a.column - b.column)
  const rows = Math.abs(a.row - b.row)
  return (rows === 0 && columns === 1) || (rows === 1 && columns === 0.5)
}

function isBorder({ column, row }: MapNode): boolean {
  const rows = Math.abs(row - MIDDLE)
  // Each row is half a column shorter on both sides than the one that is closer to the middle.
  return rows === RADIUS || Math.abs(column - MIDDLE) === RADIUS - rows / 2
}

function spawnNextTo({ column, row }: MapNode, node: number): SpawnPoint {
  const scale = SPAWN_RADIUS / RADIUS
  return {
    column: MIDDLE + (column - MIDDLE) * scale,
    row: MIDDLE + (row - MIDDLE) * scale,
    node,
  }
}

/** The angle from straight up to the spawn point, seen from the middle, from 0 to below a full turn. */
function clockwiseFromTop({ column, row }: SpawnPoint): number {
  const angle = Math.atan2(column - MIDDLE, MIDDLE - row)
  return angle < 0 ? angle + 2 * Math.PI : angle
}

export const SURVIVAL_MAP = createSurvivalMap()

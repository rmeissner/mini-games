// Makes random maps for you and the computer: two mirrored halves, connected by nodes in the middle.

import {
  COMPUTER,
  centerNode,
  type GameMap,
  type MapNode,
  mainNode,
  outerNode,
  type Path,
  YOU,
} from './map'

/** How the generated maps are offered. They share one best time. */
export const GENERATED = { id: 'generated', name: 'Generated' }

/** How many nodes are in each row of a half, from the main node to the middle. */
const HALVES = [[2], [3], [2, 1], [1, 2], [2, 2], [3, 1], [1, 3]]
/** Where the nodes of a row can be, by their number. All rows have their center at column 1. */
const COLUMNS: Readonly<Record<number, readonly (readonly number[])[]>> = {
  1: [[1]],
  2: [
    [0.5, 1.5],
    [0, 2],
  ],
  3: [[0, 1, 2]],
  4: [[-0.5, 0.5, 1.5, 2.5]],
}
/** How many nodes are in the middle. A single one would be too easy to hold. */
const MIDDLES = [2, 3, 4]
/** Over how many columns a path can go. A longer one would come too close to the nodes in between. */
const MAX_WIDTH = 2
/** How often a path is added that is not needed to reach all nodes. */
const EXTRA_PATHS = 0.6

export function generateMap(random: () => number = Math.random): GameMap {
  function pick<T>(list: readonly T[]): T {
    return list[Math.floor(random() * list.length)] as T
  }
  function columnsFor(count: number): readonly number[] {
    return pick(COLUMNS[count] ?? [])
  }

  const rows = pick(HALVES).map(columnsFor)
  const middleRow = rows.length + 1
  const towers = rows.flatMap((columns, index) =>
    columns.map((column) => outerNode(column, index + 1)),
  )
  const half = [mainNode(1, 0, COMPUTER), ...towers]
  const middle = columnsFor(pick(MIDDLES)).map((column) =>
    column === 1 ? centerNode(column, middleRow) : outerNode(column, middleRow),
  )
  const other = half.map((node) => ({
    ...node,
    row: 2 * middleRow - node.row,
    owner: node.main ? YOU : null,
  }))
  const nodes = [...half, ...middle, ...other]

  /** The node at the same place in the other half. Those in the middle are their own. */
  function mirrored(index: number): number {
    return index < half.length ? index + half.length + middle.length : index
  }
  const upper = connect([...half, ...middle], random)
  const lower = upper
    .map(([a, b]): Path => [mirrored(a), mirrored(b)])
    // Without the paths within the middle, which are already there.
    .filter(([a, b]) => Math.max(a, b) >= half.length + middle.length)

  // The board starts at column 0.
  const left = Math.min(...nodes.map(({ column }) => column))
  return {
    ...GENERATED,
    nodes: nodes.map((node) => ({ ...node, column: node.column - left })),
    paths: [...upper, ...lower],
  }
}

/**
 * Connects all nodes by random paths that do not cross.
 *
 * A path is only left out if it would cross another one, or if it is not needed: its nodes are
 * already connected, and each of them has a path to another row. So each node in the middle is its own
 * way between the halves. Every node is reached, as the paths within a row never cross others.
 */
function connect(nodes: readonly MapNode[], random: () => number): readonly Path[] {
  const paths: Path[] = []
  /** For each node, the number of its part. Nodes with the same number are connected. */
  let parts = nodes.map((_, index) => index)
  /** The nodes with a path to another row. */
  const linked = new Set<number>()
  for (const path of shuffled(possiblePaths(nodes), random)) {
    const [a, b] = path
    if (paths.some((other) => cross(nodes, path, other))) continue
    const isBetweenRows = nodes[a]?.row !== nodes[b]?.row
    const isNeeded = parts[a] !== parts[b] || (isBetweenRows && !(linked.has(a) && linked.has(b)))
    if (!isNeeded && random() >= EXTRA_PATHS) continue
    paths.push(path)
    parts = parts.map((part) => (part === parts[b] ? (parts[a] as number) : part))
    if (isBetweenRows) linked.add(a).add(b)
  }
  return paths
}

/** From each node to those close to it in the next row, and to the next one in its own row. So none runs over a node. */
function possiblePaths(nodes: readonly MapNode[]): Path[] {
  return nodes.flatMap((node, a) =>
    nodes.flatMap((other, b): Path[] => {
      const nextInRow = b === a + 1 && other.row === node.row
      const isClose = Math.abs(other.column - node.column) <= MAX_WIDTH
      const inNextRow = other.row === node.row + 1 && isClose
      return nextInRow || inNextRow ? [[a, b]] : []
    }),
  )
}

/** Whether two possible paths cross. Only those between the same two rows can. */
function cross(nodes: readonly MapNode[], [a, b]: Path, [c, d]: Path): boolean {
  const [from, to, otherFrom, otherTo] = [nodes[a], nodes[b], nodes[c], nodes[d]]
  if (!from || !to || !otherFrom || !otherTo) return false
  if (from.row !== otherFrom.row || to.row !== otherTo.row) return false
  return (from.column - otherFrom.column) * (to.column - otherTo.column) < 0
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  return list
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item)
}

// Where the nodes are on the board. Drawing and tapping both go by this.

import type { Grid, MapNode } from '../model/map'

/** In CSS pixels from the top left of the board. */
export interface Point {
  readonly x: number
  readonly y: number
}

export interface Layout {
  /** The middle of each node. */
  readonly centers: readonly Point[]
  /** Each spawn point, which can be outside of the board. */
  readonly spawns: readonly Point[]
  /** The measure of everything that is drawn: the room that each node has in both directions. */
  readonly unit: number
  /** How far apart columns are, and rows. */
  readonly stepX: number
  readonly stepY: number
}

/** How much further apart nodes may be in one direction than in the other. */
const STRETCH = 1.4

/**
 * The room around the outer nodes on both sides together, in units, so that the ring of a held node
 * is not cut off. More above and below, where the larger main nodes are.
 */
const MARGIN_X = 1.2
const MARGIN_Y = 1.4

/** More room on both sides together, where the lines to the spawn points start. */
const SPAWN_MARGIN = 0.6

export function layoutBoard(
  { nodes, spawns = [] }: Pick<Grid, 'nodes' | 'spawns'>,
  width: number,
  height: number,
): Layout {
  const margin = spawns.length > 0 ? SPAWN_MARGIN : 0
  const columns = Math.max(...nodes.map((node) => node.column))
  const rows = Math.max(...nodes.map((node) => node.row))
  const roomX = width / (columns + MARGIN_X + margin)
  const roomY = height / (rows + MARGIN_Y + margin)
  const unit = Math.min(roomX, roomY)
  // Uses more of a wide or tall screen, so that the balls have a longer way to be seen.
  const stepX = Math.min(roomX, unit * STRETCH)
  const stepY = Math.min(roomY, unit * STRETCH)
  function place({ column, row }: Pick<MapNode, 'column' | 'row'>): Point {
    return {
      x: width / 2 + (column - columns / 2) * stepX,
      y: height / 2 + (row - rows / 2) * stepY,
    }
  }
  return { centers: nodes.map(place), spawns: spawns.map(place), unit, stepX, stepY }
}

export function radiusOf(node: MapNode, unit: number): number {
  return unit * (node.main ? 0.38 : 0.3)
}

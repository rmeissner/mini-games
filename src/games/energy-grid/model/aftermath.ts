// What special energy does once it is used up: to the ball or node that did it, or to all around it.

import type { Ball, Meeting } from './ball'
import type { EnergyKind } from './energy-kind'
import { type MapNode, WAVES } from './map'
import type { EnergyNode } from './node'

/** The place of a node or a spawn point. */
type GridPoint = Pick<MapNode, 'column' | 'row'>

/** All values to balance it with. */
export const AFTERMATH = {
  /** What an infected ball loses per second, as a share of the energy that it had then. */
  ballPoison: 0.1,
  /** What an infected node loses per second, as a share of its capacity, and for how long. */
  nodePoison: 0.02,
  poisonLasts: 5,
  jamLasts: 1.5,
  /** How far an explosion reaches, in paths, and the share of its energy that a node loses. */
  blastRadius: 0.6,
  blastLoss: 0.25,
}

/** How far apart two rows are, in paths. Less than columns, so that all neighbors are equally far. */
export const ROW_DISTANCE = Math.sqrt(3) / 2

/** A ball used up energy of this kind. */
export function affectBall(ball: Ball, { aftermath }: EnergyKind): void {
  if (aftermath === 'poison') ball.infect(AFTERMATH.ballPoison)
}

/** A node used up energy of this kind, and did not get lost. */
export function affectNode(node: EnergyNode, { aftermath }: EnergyKind): void {
  if (aftermath === 'poison') node.infect(AFTERMATH.nodePoison, AFTERMATH.poisonLasts)
  if (aftermath === 'rust') node.loseLevel()
  if (aftermath === 'jam') node.jam(AFTERMATH.jamLasts)
}

/**
 * Lets energy explode, which only hits what belongs to players. Returns the balls that are left.
 * Balls count the points for their ends, see `BallStart.from`.
 */
export function explode(
  at: Meeting,
  points: readonly GridPoint[],
  nodes: readonly EnergyNode[],
  balls: readonly Ball[],
): readonly Ball[] {
  const center = pointOn(at, points)
  const isHit = (point: GridPoint) => distance(center, point) < AFTERMATH.blastRadius
  for (const node of nodes) {
    if (node.owner !== null && isHit(node)) node.loseShare(AFTERMATH.blastLoss)
  }
  return balls.filter((ball) => ball.player === WAVES || !isHit(pointOn(ball, points)))
}

function pointOn({ from, to, progress }: Meeting, points: readonly GridPoint[]): GridPoint {
  const start = points[from]
  const end = points[to]
  if (!start || !end) throw new Error(`There is no path from ${from} to ${to}`)
  return {
    column: start.column + (end.column - start.column) * progress,
    row: start.row + (end.row - start.row) * progress,
  }
}

/** In paths. */
function distance(a: GridPoint, b: GridPoint): number {
  return Math.hypot(a.column - b.column, (a.row - b.row) * ROW_DISTANCE)
}

// Finds the node that a finger or the mouse taps on the board.

import type { LevelNode } from '../model/level'
import { layoutBoard, type Point } from './layout'

/** At least a target of 44px, also for nodes that are drawn smaller. */
const MIN_TOLERANCE = 22

/** The node whose center is closest to the point and within the tolerance, or null. */
export function nearestNode(
  point: Point,
  centers: readonly Point[],
  tolerance: number,
): number | null {
  const distances = centers.map((center) => Math.hypot(center.x - point.x, center.y - point.y))
  const nearest = Math.min(...distances)
  return nearest <= tolerance ? distances.indexOf(nearest) : null
}

/** Reports each tap on the board, with the node below it. */
export function listenForTaps(
  canvas: HTMLCanvasElement,
  nodes: () => readonly LevelNode[],
  onTap: (node: number | null) => void,
): void {
  // Already when the finger goes down, as the game does not wait.
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return
    const box = canvas.getBoundingClientRect()
    const { centers, unit } = layoutBoard(nodes(), box.width, box.height)
    const point = { x: event.clientX - box.left, y: event.clientY - box.top }
    onTap(nearestNode(point, centers, Math.max(MIN_TOLERANCE, unit * 0.4)))
  })
}

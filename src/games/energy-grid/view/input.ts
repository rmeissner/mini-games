// Follows a finger or the mouse on the board, and finds the nodes below it.

import type { Grid } from '../model/map'
import type { Session } from '../session'
import { layoutBoard, type Point } from './layout'

/** At least a target of 44px, also for nodes that are drawn smaller. */
const MIN_TOLERANCE = 22

/** The most that two checked points on the way of a finger are apart. */
const STEP = 4

/** A finger that moves less than this is still tapping, as a tap is never quite still. */
const MIN_DRAG = 10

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

/**
 * The nodes below a finger that moves in a straight line, checked in small steps, as a fast one can
 * skip a node between two events. The last entry is for where it is now.
 */
export function nodesAlong(
  from: Point,
  to: Point,
  centers: readonly Point[],
  tolerance: number,
): (number | null)[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP))
  return Array.from({ length: steps }, (_, step) => {
    const share = (step + 1) / steps
    const point = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
    return nearestNode(point, centers, tolerance)
  })
}

/**
 * Reports presses and drags on the board to the session. Returns a function that says where the
 * finger was last, for drawing.
 */
export function listenForDrags(
  canvas: HTMLCanvasElement,
  grid: () => Pick<Grid, 'nodes' | 'spawns'>,
  session: Pick<Session, 'press' | 'dragTo' | 'release' | 'cancelDrag'>,
): () => Point {
  /** The pointer that is down. */
  let pointer: number | undefined
  let finger: Point = { x: 0, y: 0 }
  /** Whether the finger has moved far enough for a drag. */
  let dragging = false
  /** The node that was reported last. */
  let over: number | null = null

  function locate(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    const point = { x: event.clientX - box.left, y: event.clientY - box.top }
    return { point, ...layoutBoard(grid(), box.width, box.height) }
  }

  function follow(event: PointerEvent): void {
    const { point, centers, unit } = locate(event)
    // Until then, the finger stays where it went down.
    dragging ||= Math.hypot(point.x - finger.x, point.y - finger.y) >= MIN_DRAG
    if (!dragging) return
    // Wider than for a press, so that letting go just next to a target does not store.
    const way = nodesAlong(finger, point, centers, Math.max(MIN_TOLERANCE, unit * 0.5))
    finger = point
    for (const node of way) {
      if (node === over) continue
      over = node
      session.dragTo(node)
    }
  }

  // Already when the finger goes down, as the game does not wait.
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return
    pointer = event.pointerId
    // So that a drag can leave the board.
    canvas.setPointerCapture(pointer)
    const { point, centers, unit } = locate(event)
    finger = point
    dragging = false
    over = nearestNode(point, centers, Math.max(MIN_TOLERANCE, unit * 0.4))
    session.press(over)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === pointer) follow(event)
  })
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId !== pointer) return
    follow(event)
    pointer = undefined
    session.release()
  })
  // Holding a finger would open a menu. A right click, which starts no drag, keeps its menu.
  canvas.addEventListener('contextmenu', (event) => {
    if (pointer !== undefined) event.preventDefault()
  })
  canvas.addEventListener('pointercancel', (event) => {
    if (event.pointerId !== pointer) return
    pointer = undefined
    session.cancelDrag()
  })

  return () => finger
}

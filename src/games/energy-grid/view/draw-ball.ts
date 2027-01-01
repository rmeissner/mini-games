// How balls look.

import type { ReadonlyBall } from '../model/ball'
import type { Point } from './layout'
import { colorsOf, type Pen, pointTowards, radiusAt } from './pen'

/** The place on a path. It counts from edge to edge, so that a ball is seen for its whole way. */
function pointOn(pen: Pen, { from, to, progress }: ReadonlyBall): Point {
  const start = pointTowards(pen, from, to, radiusAt(pen, from))
  const end = pointTowards(pen, to, from, radiusAt(pen, to))
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  }
}

export function drawBall(pen: Pen, ball: ReadonlyBall): void {
  const { context, unit, glow } = pen
  const center = pointOn(pen, ball)
  const radius = Math.max(2.5, unit * 0.032)
  const color = colorsOf(pen, ball.player).outline
  glow(context, color, center, radius, radius * 3)
  context.fillStyle = color
  context.beginPath()
  context.arc(center.x, center.y, radius, 0, 2 * Math.PI)
  context.fill()
}

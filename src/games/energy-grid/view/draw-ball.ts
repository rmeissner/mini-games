// How balls look.

import type { ReadonlyBall } from '../model/ball'
import { colorsOf, type Pen, pointTowards, radiusAt } from './pen'

/** A ball goes from edge to edge, so that it is seen for its whole way. */
export function drawBall(pen: Pen, ball: ReadonlyBall): void {
  const { context, unit } = pen
  const start = pointTowards(pen, ball.from, ball.to, radiusAt(pen, ball.from))
  const end = pointTowards(pen, ball.to, ball.from, radiusAt(pen, ball.to))
  const x = start.x + (end.x - start.x) * ball.progress
  const y = start.y + (end.y - start.y) * ball.progress
  context.fillStyle = colorsOf(pen, ball.player).outline
  context.beginPath()
  context.arc(x, y, Math.max(2.5, unit * 0.032), 0, 2 * Math.PI)
  context.fill()
}

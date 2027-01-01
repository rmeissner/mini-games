// How balls look, and the sparks where they cancel each other out.

import type { Meeting, ReadonlyBall } from '../model/ball'
import type { Spark } from './effects'
import type { Point } from './layout'
import { colorsOf, type Pen, pointTowards, radiusAt } from './pen'

/** The place on a path. It counts from edge to edge, so that a ball is seen for its whole way. */
function pointOn(pen: Pen, { from, to, progress }: Meeting): Point {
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

/** Short rays that fly apart where balls cancelled each other out. */
export function drawSpark(pen: Pen, spark: Spark): void {
  const { context, colors, unit } = pen
  const { x, y } = pointOn(pen, spark)
  const inner = unit * (0.03 + 0.09 * spark.age)
  const outer = inner + unit * 0.07 * (1 - spark.age)
  context.save()
  context.globalAlpha = 1 - spark.age * spark.age
  context.strokeStyle = colors.text
  context.lineWidth = unit * 0.022
  context.lineCap = 'round'
  context.beginPath()
  for (let ray = 0; ray < 6; ray++) {
    const angle = (ray / 6) * 2 * Math.PI
    context.moveTo(x + inner * Math.cos(angle), y + inner * Math.sin(angle))
    context.lineTo(x + outer * Math.cos(angle), y + outer * Math.sin(angle))
  }
  context.stroke()
  context.restore()
}

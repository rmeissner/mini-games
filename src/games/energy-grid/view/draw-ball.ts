// How balls look, and the sparks where they cancel each other out.

import type { Meeting, ReadonlyBall } from '../model/ball'
import { formatAmount } from './amount'
import type { Spark } from './effects'
import { ENERGY_SIGNS } from './energy-signs'
import type { Point } from './layout'
import { colorsOf, drawSign, type Pen, pointTowards, radiusAt } from './pen'

/** A ball with at least this radius shows its energy, or the sign of its kind. */
const NUMBER_RADIUS = 7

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
  const { context, colors, unit, glow } = pen
  const center = pointOn(pen, ball)
  const radius = ballRadius(pen, ball.energy)
  const color = colorsOf(pen, ball.player).outline
  // A narrower glow for big balls, so that they do not look bigger than a node.
  glow(context, color, center, radius, Math.min(radius * 3, unit * 0.14))
  context.fillStyle = color
  context.beginPath()
  context.arc(center.x, center.y, radius, 0, 2 * Math.PI)
  context.fill()
  const sign = ENERGY_SIGNS.get(ball.kind)
  if (sign) {
    // The color of the waves stays as a ring around it.
    context.fillStyle = colors.kinds.get(ball.kind) ?? color
    context.beginPath()
    context.arc(center.x, center.y, radius * 0.84, 0, 2 * Math.PI)
    context.fill()
  }
  if (radius < NUMBER_RADIUS) return
  if (sign) drawSign(pen, sign.path, center, radius * 1.1, colors.background)
  else drawBallNumber(pen, ball.energy, center, radius)
}

/** The area of a ball grows with its energy, up to a size well below that of a node. */
function ballRadius({ unit }: Pen, energy: number): number {
  const ordinary = Math.max(2.5, unit * 0.032)
  const radius = Math.min(unit * 0.2, ordinary * Math.sqrt(energy))
  // Rounded up to half pixels, so that glow.ts has only a few sizes to draw and keep.
  return Math.ceil(radius * 2) / 2
}

function drawBallNumber(pen: Pen, energy: number, center: Point, radius: number): void {
  const { context, colors } = pen
  context.fillStyle = colors.background
  context.font = `700 ${Math.max(10, radius)}px system-ui, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(formatAmount(energy), center.x, center.y)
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

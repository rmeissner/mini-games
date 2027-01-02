// How balls look.

import type { ReadonlyBall } from '../model/ball'
import { SPECIAL } from '../model/energy-kind'
import { formatAmount } from './amount'
import { ENERGY_SIGNS } from './energy-signs'
import type { Point } from './layout'
import { colorsOf, drawSign, type Pen, pointOn } from './pen'

/** A ball with at least this radius shows its energy, or the sign of its kind. */
const NUMBER_RADIUS = 7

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
  // An infected ball looks like poison, but it is one of a player and has a number.
  const kind = ball.poison > 0 ? SPECIAL.poison : ball.kind
  const inside = colors.kinds.get(kind)
  if (inside) {
    // The color of the player stays as a ring around it.
    context.fillStyle = inside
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

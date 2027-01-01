// How paths look.

import { centerOf, type Pen } from './pen'

export function drawPaths(pen: Pen): void {
  const { context, colors, game, unit } = pen
  context.lineWidth = unit * 0.05
  context.strokeStyle = colors.path
  for (const [a, b] of game.paths) {
    const start = centerOf(pen, a)
    const end = centerOf(pen, b)
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.stroke()
  }
}

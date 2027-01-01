// How paths look, and the arrows that show where the nodes send to.

import { centerOf, colorsOf, type Pen, pointTowards, radiusAt } from './pen'

/** The paths, with those from the selected node marked. */
export function drawPaths(pen: Pen, selected: number | undefined): void {
  const { context, colors, game, unit } = pen
  context.lineWidth = unit * 0.05
  for (const [a, b] of game.paths) {
    const marked = a === selected || b === selected
    context.strokeStyle = marked ? colors.selection : colors.path
    const start = centerOf(pen, a)
    const end = centerOf(pen, b)
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.stroke()
  }
}

/** A small open tip next to the node that shows where it sends to. */
export function drawArrow(pen: Pen, from: number, to: number): void {
  const { context, colors, game, unit } = pen
  const owner = game.nodes[from]?.owner ?? null
  if (owner === null) return
  const radius = radiusAt(pen, from)
  // Starts outside the ring of a selection.
  const back = pointTowards(pen, from, to, radius + unit * 0.16)
  const tip = pointTowards(pen, from, to, radius + unit * 0.24)
  // Half the width of the tip, at a right angle to the path.
  const side = { x: (back.y - tip.y) * 0.95, y: (tip.x - back.x) * 0.95 }
  context.save()
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(back.x + side.x, back.y + side.y)
  context.lineTo(tip.x, tip.y)
  context.lineTo(back.x - side.x, back.y - side.y)
  // The edge sets it apart from the balls below it.
  context.strokeStyle = colors.background
  context.lineWidth = unit * 0.08
  context.stroke()
  context.strokeStyle = colorsOf(pen, owner).outline
  context.lineWidth = unit * 0.045
  context.stroke()
  context.restore()
}

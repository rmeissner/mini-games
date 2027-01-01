// How paths look, with the links on them, and the arrows that show where the nodes send to.

import { canUse, type Mode } from '../session'
import type { Point } from './layout'
import { centerOf, colorsOf, type Pen, pointTowards, radiusAt } from './pen'

/**
 * The paths, with those marked that the selected node can use in the current mode. The one to the
 * target of a drag is much wider.
 */
export function drawPaths(
  pen: Pen,
  selected: number | undefined,
  mode: Mode,
  target: number | undefined,
): void {
  const { context, colors, game, unit } = pen
  for (const [a, b] of game.paths) {
    const other = a === selected ? b : a
    const isSelected = a === selected || b === selected
    const marked = isSelected && canUse({ game, mode }, selected, other)
    context.strokeStyle = marked ? colors.selection : colors.path
    context.lineWidth = unit * (marked && other === target ? 0.13 : 0.05)
    const start = centerOf(pen, a)
    const end = centerOf(pen, b)
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.stroke()
  }
}

/** A faint line from a node to the finger, which shows where a drag comes from. */
export function drawFingerLine(pen: Pen, from: number, finger: Point): void {
  const { context, colors, unit } = pen
  const start = centerOf(pen, from)
  context.save()
  context.globalAlpha = 0.5
  context.strokeStyle = colors.selection
  context.lineWidth = unit * 0.04
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(start.x, start.y)
  context.lineTo(finger.x, finger.y)
  context.stroke()
  context.restore()
}

/**
 * A link is two rails next to its path, which leave room for the balls and the arrow of a flow. At
 * the node that it makes stronger, they end in an arc that holds it.
 */
export function drawLinks(pen: Pen): void {
  const { context, game, unit } = pen
  context.save()
  context.lineWidth = unit * 0.035
  context.lineCap = 'round'
  for (const { index, linkedTo, owner } of game.nodes) {
    // A node may be lost before the next step ends its link.
    if (owner === null || linkedTo === null || !game.canLink(index, linkedTo)) continue
    const start = centerOf(pen, index)
    const end = centerOf(pen, linkedTo)
    // The direction from the stronger node back to the one that links.
    const angle = Math.atan2(start.y - end.y, start.x - end.x)
    const hold = radiusAt(pen, linkedTo) + unit * 0.08
    const apart = unit * 0.085
    const spread = Math.asin(apart / hold)
    context.strokeStyle = colorsOf(pen, owner).outline
    context.beginPath()
    for (const side of [-1, 1]) {
      // From the middle of the linking node, which covers the start when it is drawn.
      context.moveTo(
        start.x - side * apart * Math.sin(angle),
        start.y + side * apart * Math.cos(angle),
      )
      context.lineTo(
        end.x + hold * Math.cos(angle + side * spread),
        end.y + hold * Math.sin(angle + side * spread),
      )
    }
    context.stroke()
    context.lineWidth = unit * 0.05
    context.beginPath()
    context.arc(end.x, end.y, hold, angle - 0.9, angle + 0.9)
    context.stroke()
    context.lineWidth = unit * 0.035
  }
  context.restore()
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

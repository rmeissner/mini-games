// How nodes look, with their energy and outline.

import { COMPUTER } from '../model/level'
import type { ReadonlyNode } from '../model/node'
import { type Point, radiusOf } from './layout'
import { colorsOf, type Pen } from './pen'

/** Main nodes are hexagons, all others are circles. */
function traceShape({ context }: Pen, main: boolean, { x, y }: Point, radius: number): void {
  context.beginPath()
  if (!main) {
    context.arc(x, y, radius, 0, 2 * Math.PI)
    return
  }
  for (let corner = 0; corner < 6; corner++) {
    const angle = (corner / 6 - 1 / 4) * 2 * Math.PI
    context.lineTo(x + radius * Math.cos(angle), y + radius * Math.sin(angle))
  }
  context.closePath()
}

export function drawNode(pen: Pen, node: ReadonlyNode, center: Point): void {
  const { context, colors, unit } = pen
  const radius = radiusOf(node, unit)
  traceShape(pen, node.main, center, radius)
  context.fillStyle = colors.background
  context.fill()
  drawEnergy(pen, node, center, radius)
  drawOutline(pen, node, center, radius)

  context.fillStyle = colors.text
  context.font = `700 ${Math.max(14, radius * 0.7)}px system-ui, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(String(Math.floor(node.energy)), center.x, center.y)
}

/** Fills the node from the bottom, as far as it is full, with the color of whose energy it is. */
function drawEnergy(pen: Pen, node: ReadonlyNode, center: Point, radius: number): void {
  const { context } = pen
  const player = node.owner ?? node.charger
  if (player === null) return
  const height = 2 * radius * (node.energy / node.capacity)
  context.save()
  traceShape(pen, node.main, center, radius)
  context.clip()
  context.fillStyle = colorsOf(pen, player).fill
  context.fillRect(center.x - radius, center.y + radius - height, 2 * radius, height)
  context.restore()
}

/**
 * The outline has the color of the owner. It is dashed for energy of the computer, so that the
 * players can be told apart without color.
 */
function drawOutline(pen: Pen, node: ReadonlyNode, center: Point, radius: number): void {
  const { context, colors, unit } = pen
  context.save()
  context.strokeStyle = node.owner === null ? colors.neutral : colorsOf(pen, node.owner).outline
  context.lineWidth = unit * (node.owner === null ? 0.025 : 0.05)
  if ((node.owner ?? node.charger) === COMPUTER) context.setLineDash([unit * 0.1, unit * 0.05])
  traceShape(pen, node.main, center, radius)
  context.stroke()
  context.restore()
}

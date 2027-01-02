// How a shield looks that was cast on a node.

import { COMPUTER, SECOND_COMPUTER } from '../model/map'
import { type ReadonlyShield, SHIELD } from '../model/shield'
import { setDashes } from './draw-node'
import { centerOf, colorsOf, type Pen, radiusAt } from './pen'

/**
 * A faint disc around the node, with a ring that opens clockwise from the top while the time runs
 * out. Both have the color of its player, whoever owns the node. The ring has the pattern of the
 * player too, as the outline of a node has.
 */
export function drawShield(pen: Pen, { player, node, left }: ReadonlyShield): void {
  if (node === null) return
  const { context, unit } = pen
  const { x, y } = centerOf(pen, node)
  const radius = radiusAt(pen, node) + unit * 0.18
  const color = colorsOf(pen, player).outline
  context.save()
  context.beginPath()
  context.arc(x, y, radius, 0, 2 * Math.PI)
  context.globalAlpha = 0.3
  context.fillStyle = color
  context.fill()
  context.globalAlpha = 1
  context.strokeStyle = color
  context.lineWidth = unit * 0.05
  const length = 2 * Math.PI * radius
  if (player === COMPUTER) setDashes(pen, length, 0.15, 2 / 3)
  if (player === SECOND_COMPUTER) {
    context.lineCap = 'round'
    setDashes(pen, length, 0.1, 0)
  }
  const gone = 1 - left / SHIELD.lasts
  context.beginPath()
  context.arc(x, y, radius, (gone * 2 - 1 / 2) * Math.PI, (3 / 2) * Math.PI)
  context.stroke()
  context.restore()
}

// What is only on the board of Survival Mode: where the waves come in, what the next one brings, and
// the collected energy.

import type { WaveProgress } from '../match'
import { WAVES } from '../model/map'
import { formatAmount } from './amount'
import { ENERGY_SIGNS } from './energy-signs'
import { centerOf, colorsOf, drawSign, type Pen, pointTowards, radiusAt } from './pen'

/** A line from outside to each border node. Those where the next wave comes in are lit up. */
export function drawSpawns(pen: Pen, { nextSpawns }: WaveProgress): void {
  const { context, colors, game, unit } = pen
  context.save()
  game.spawns.forEach(({ node }, index) => {
    const isNext = nextSpawns.includes(index)
    const spawn = game.nodes.length + index
    const start = pointTowards(pen, node, spawn, radiusAt(pen, node))
    const end = centerOf(pen, spawn)
    const color = isNext ? colorsOf(pen, WAVES).outline : colors.path
    // Fades out, as nothing is at its end.
    const gradient = context.createLinearGradient(start.x, start.y, end.x, end.y)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, colors.background)
    context.strokeStyle = gradient
    context.lineWidth = unit * (isNext ? 0.08 : 0.05)
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.stroke()
    if (isNext) drawWarning(pen, node, spawn)
  })
  context.restore()
}

/** A filled tip that points at the node, so that the color is not needed to see it. */
function drawWarning(pen: Pen, node: number, spawn: number): void {
  const { context, unit } = pen
  const radius = radiusAt(pen, node)
  const tip = pointTowards(pen, node, spawn, radius + unit * 0.05)
  const back = pointTowards(pen, node, spawn, radius + unit * 0.24)
  // Half the width of the tip, at a right angle to the line.
  const side = { x: (back.y - tip.y) * 0.6, y: (tip.x - back.x) * 0.6 }
  context.fillStyle = colorsOf(pen, WAVES).outline
  context.beginPath()
  context.moveTo(tip.x, tip.y)
  context.lineTo(back.x + side.x, back.y + side.y)
  context.lineTo(back.x - side.x, back.y - side.y)
  context.fill()
}

/** In the top left corner, which the hexagon leaves free. */
export function drawCollected({ context, colors, game }: Pen): void {
  context.fillStyle = colors.text
  context.font = '700 16px system-ui, sans-serif'
  context.textAlign = 'left'
  context.textBaseline = 'top'
  context.fillText(`+${formatAmount(game.collected)}`, 8, 8)
}

/**
 * The special energy of the next wave, in the top right corner. Several kinds have no names, as there
 * is no room for them. Each one had a wave of its own before, and was shown with its name there.
 */
export function drawNextKinds(pen: Pen, { nextKinds }: WaveProgress, width: number): void {
  const { context, colors } = pen
  const [first, ...others] = nextKinds
  if (!first) return
  const radius = 10
  const y = 8 + radius
  let x = width - 8 - radius
  for (const kind of nextKinds) {
    context.fillStyle = colors.kinds.get(kind) ?? colors.text
    context.beginPath()
    context.arc(x, y, radius, 0, 2 * Math.PI)
    context.fill()
    drawSign(pen, ENERGY_SIGNS.get(kind)?.path ?? '', { x, y }, radius * 1.2, colors.background)
    // The next one is to the left.
    x -= radius * 2.4
  }
  context.fillStyle = colors.text
  context.font = '700 14px system-ui, sans-serif'
  context.textAlign = 'right'
  context.textBaseline = 'middle'
  const text = others.length > 0 ? 'Next:' : `Next: ${ENERGY_SIGNS.get(first)?.name}`
  context.fillText(text, x + radius * 0.8, y)
}

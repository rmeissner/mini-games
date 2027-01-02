// How it looks when balls meet, and when special energy explodes or comes back.

import { AFTERMATH, ROW_DISTANCE } from '../model/aftermath'
import { SPECIAL } from '../model/energy-kind'
import type { Flash } from './effects'
import { centerOf, type Pen, pointOn, radiusAt } from './pen'

export function drawFlash(pen: Pen, flash: Flash): void {
  if (flash.what === 'meeting') drawMeeting(pen, flash)
  if (flash.what === 'blast') drawBlast(pen, flash)
  if (flash.what === 'return') drawReturn(pen, flash)
}

/** Short rays that fly apart where balls cancelled each other out. */
function drawMeeting(pen: Pen, flash: Flash): void {
  const { context, colors, unit } = pen
  const { x, y } = pointOn(pen, flash)
  const inner = unit * (0.03 + 0.09 * flash.age)
  const outer = inner + unit * 0.07 * (1 - flash.age)
  context.save()
  context.globalAlpha = 1 - flash.age * flash.age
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

/**
 * A disc that grows quickly to the area that the explosion hits, and fades. It is as stretched as
 * the board.
 */
function drawBlast(pen: Pen, { from, to, progress, age }: Flash): void {
  const { context, colors, unit, stepX, stepY } = pen
  const radius = AFTERMATH.blastRadius * (1 - (1 - age) ** 3)
  // From center to center, as the rules count.
  const start = centerOf(pen, from)
  const end = centerOf(pen, to)
  const x = start.x + (end.x - start.x) * progress
  const y = start.y + (end.y - start.y) * progress
  const color = colors.kinds.get(SPECIAL.spark) ?? colors.text
  context.save()
  context.beginPath()
  context.ellipse(x, y, radius * stepX, (radius * stepY) / ROW_DISTANCE, 0, 0, 2 * Math.PI)
  context.globalAlpha = 0.45 * (1 - age)
  context.fillStyle = color
  context.fill()
  context.globalAlpha = 1 - age
  context.strokeStyle = color
  context.lineWidth = unit * 0.05
  context.stroke()
  context.restore()
}

/** A ring that closes in on the node where the energy starts again. */
function drawReturn(pen: Pen, { from, age }: Flash): void {
  const { context, colors, unit } = pen
  const { x, y } = centerOf(pen, from)
  context.save()
  context.globalAlpha = 1 - age * age
  context.strokeStyle = colors.kinds.get(SPECIAL.respawn) ?? colors.text
  context.lineWidth = unit * 0.06
  context.beginPath()
  context.arc(x, y, radiusAt(pen, from) + unit * 0.35 * (1 - age), 0, 2 * Math.PI)
  context.stroke()
  context.restore()
}

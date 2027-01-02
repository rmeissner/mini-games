// How nodes look, with all that is drawn around them.

import { type EnergyKind, SPECIAL } from '../model/energy-kind'
import { COMPUTER, SECOND_COMPUTER, YOU } from '../model/map'
import type { ReadonlyNode } from '../model/node'
import { formatAmount } from './amount'
import type { Pulse } from './effects'
import { ENERGY_SIGNS } from './energy-signs'
import { type Point, radiusOf } from './layout'
import { centerOf, colorsOf, drawSign, FAINT_ROUTE, type Marks, type Pen, radiusAt } from './pen'
import { SIGNS } from './signs'

/** The share of the hold during which no ring is drawn yet. */
const CHARGE_UNSEEN = 0.3

/** Wider than a finger, also around the nodes of a small board. */
const MIN_CHARGE_RADIUS = 34

/** The most levels that are shown as dots. */
const MAX_DOTS = 5

/** A main node glows in the color of its owner. */
export function drawMainGlow(pen: Pen, node: ReadonlyNode, center: Point): void {
  const { context, unit, glow } = pen
  if (node.owner === null) return
  // The disc of the glow stays inside the hexagon, so that it does not show in the gaps of a dashed
  // outline. A wider blur could be cut off at the edge of the board.
  const radius = radiusOf(node, unit) * 0.86
  glow(context, colorsOf(pen, node.owner).outline, center, radius, unit * 0.17)
}

/** A ring that grows and fades, in the color of the new owner, or of rust. */
export function drawPulse(pen: Pen, { node, owner, rusted, age }: Pulse): void {
  const { context, colors, game, unit } = pen
  const changed = game.nodes[node]
  if (!changed) return
  const radius = radiusOf(changed, unit) + unit * (0.04 + 0.2 * age)
  context.save()
  context.globalAlpha = 1 - age
  const color = owner === null ? colors.neutral : colorsOf(pen, owner).outline
  context.strokeStyle = (rusted && colors.kinds.get(SPECIAL.rust)) || color
  context.lineWidth = unit * 0.05
  traceShape(pen, changed.main, centerOf(pen, node), radius)
  context.stroke()
  context.restore()
}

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
  // Makes room for the dots below the number.
  const lift = node.level > 1 ? radius * 0.1 : 0
  context.fillText(formatAmount(node.energy), center.x, center.y - lift)
  if (node.level > 1) drawLevel(pen, node.level, center, radius)
  if (node.owner === YOU && node.canUpgrade) drawUpgradeArrow(pen, center, radius)
}

/**
 * The sign of a chosen type, in a small disc on the outline at the top right, where it covers
 * neither the number nor the upgrade arrow.
 */
export function drawBadge(pen: Pen, node: ReadonlyNode, center: Point): void {
  const { context, colors, unit } = pen
  const { type, owner } = node
  // Only an owned node has a chosen type.
  if (type.kind === 'basic' || owner === null) return
  const radius = radiusOf(node, unit)
  const x = center.x + radius * Math.SQRT1_2
  const y = center.y - radius * Math.SQRT1_2
  // Not smaller, as the sign could not be told apart anymore.
  const size = Math.max(7.5, radius * 0.36)
  context.beginPath()
  context.arc(x, y, size, 0, 2 * Math.PI)
  context.fillStyle = colors.background
  context.fill()
  context.strokeStyle = colorsOf(pen, owner).outline
  context.lineWidth = unit * 0.02
  context.stroke()
  drawSign(pen, SIGNS[type.kind].path, { x, y }, size * 1.4, colors.text)
}

/** What special energy did to the node, as long as it lasts: poison at the bottom right, a jam left. */
export function drawAilments(pen: Pen, node: ReadonlyNode, center: Point): void {
  if (node.isInfected) drawAilment(pen, node, center, SPECIAL.poison, 1)
  if (node.isJammed) drawAilment(pen, node, center, SPECIAL.jammer, -1)
}

/** The sign of the energy on the outline, in the same colors as on its balls. */
function drawAilment(
  pen: Pen,
  node: ReadonlyNode,
  center: Point,
  kind: EnergyKind,
  side: 1 | -1,
): void {
  const { context, colors, unit } = pen
  const radius = radiusOf(node, unit)
  const x = center.x + side * radius * Math.SQRT1_2
  const y = center.y + radius * Math.SQRT1_2
  const size = Math.max(8.5, radius * 0.4)
  context.beginPath()
  context.arc(x, y, size, 0, 2 * Math.PI)
  context.fillStyle = colors.kinds.get(kind) ?? colors.text
  context.fill()
  // The edge sets it apart from what is below it.
  context.strokeStyle = colors.background
  context.lineWidth = unit * 0.03
  context.stroke()
  drawSign(pen, ENERGY_SIGNS.get(kind)?.path ?? '', { x, y }, size * 1.2, colors.background)
}

/**
 * The ring of a held node, which closes clockwise from the top. Once closed, it is wider and glows.
 * It is wide of the node, so that it is seen around a finger.
 */
export function drawCharge(pen: Pen, index: number, charge: number): void {
  // Nothing at first, so that it does not flash with a tap or a quick drag.
  const share = (charge - CHARGE_UNSEEN) / (1 - CHARGE_UNSEEN)
  if (share <= 0) return
  const { context, colors, unit } = pen
  const { x, y } = centerOf(pen, index)
  const radius = Math.max(MIN_CHARGE_RADIUS, radiusAt(pen, index) + unit * 0.22)
  const width = Math.max(4, unit * 0.06)
  function stroke(part: number, lineWidth: number, alpha: number): void {
    context.globalAlpha = alpha
    context.lineWidth = lineWidth
    context.beginPath()
    context.arc(x, y, radius, -Math.PI / 2, (part * 2 - 1 / 2) * Math.PI)
    context.stroke()
  }
  context.save()
  context.strokeStyle = colors.text
  if (share < 1) {
    // The faint rest shows how far there is to go.
    stroke(1, width, 0.2)
    stroke(share, width, 1)
  } else {
    stroke(1, width * 3, 0.3)
    stroke(1, width * 1.4, 1)
  }
  context.restore()
}

/** A square in a disc at the top left of the node: letting go stops it from sending. */
export function drawStopSign(pen: Pen, index: number): void {
  const { context, colors, unit } = pen
  const center = centerOf(pen, index)
  // Away from the badge at the top right.
  const away = (radiusAt(pen, index) + unit * 0.09) * Math.SQRT1_2
  const x = center.x - away
  const y = center.y - away
  const size = Math.max(9, unit * 0.14)
  context.beginPath()
  context.arc(x, y, size, 0, 2 * Math.PI)
  context.fillStyle = colors.selection
  context.fill()
  // The edge sets it apart from what is below it.
  context.strokeStyle = colors.background
  context.lineWidth = unit * 0.04
  context.stroke()
  context.fillStyle = colors.background
  context.fillRect(x - size * 0.4, y - size * 0.4, size * 0.8, size * 0.8)
}

/**
 * As many dots as the level, in a row below the number. Level 1 has none, and for more than fit,
 * the level is written.
 */
function drawLevel({ context, colors }: Pen, level: number, center: Point, radius: number): void {
  context.fillStyle = colors.text
  if (level > MAX_DOTS) {
    context.font = `600 ${Math.max(9, radius * 0.36)}px system-ui, sans-serif`
    context.fillText(`L${level}`, center.x, center.y + radius * 0.52)
    return
  }
  context.beginPath()
  for (let dot = 0; dot < level; dot++) {
    const x = center.x + (dot - (level - 1) / 2) * radius * 0.23
    const y = center.y + radius * 0.5
    // Each dot is a shape of its own, without a line from the one before.
    context.moveTo(x, y)
    context.arc(x, y, Math.max(1.5, radius * 0.08), 0, 2 * Math.PI)
  }
  context.fill()
}

/** An arrow up above the number: the node can be upgraded. */
function drawUpgradeArrow({ context, colors }: Pen, { x, y }: Point, radius: number): void {
  const tip = y - radius * 0.8
  const head = radius * 0.18
  context.save()
  context.strokeStyle = colors.selection
  context.lineWidth = Math.max(2, radius * 0.1)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(x - head, tip + head)
  context.lineTo(x, tip)
  context.lineTo(x + head, tip + head)
  context.moveTo(x, tip)
  context.lineTo(x, y - radius * 0.54)
  context.stroke()
  context.restore()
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
 * The outline has the color of the owner. It is dashed for energy of the computer, and dotted for
 * that of the second one, so that the players can be told apart without color.
 */
function drawOutline(pen: Pen, node: ReadonlyNode, center: Point, radius: number): void {
  const { context, colors, unit } = pen
  context.save()
  context.strokeStyle = node.owner === null ? colors.neutral : colorsOf(pen, node.owner).outline
  context.lineWidth = unit * (node.owner === null ? 0.025 : 0.05)
  const player = node.owner ?? node.charger
  // A hexagon has sides as long as its radius.
  const length = node.main ? radius : 2 * Math.PI * radius
  if (player === COMPUTER) setDashes(pen, length, 0.15, 2 / 3)
  if (player === SECOND_COMPUTER) {
    context.lineCap = 'round'
    // The round ends alone make the dots.
    setDashes(pen, length, 0.1, 0)
  }
  traceShape(pen, node.main, center, radius)
  context.stroke()
  context.restore()
}

/**
 * Dashes that fit into the length a whole number of times, with the middle of one at its start. So
 * all corners of a hexagon look the same, and a circle has no seam. They are about `distance` units
 * apart, and `share` says how much of that is drawn.
 */
export function setDashes(
  { context, unit }: Pen,
  length: number,
  distance: number,
  share: number,
): void {
  const period = length / Math.max(1, Math.round(length / (unit * distance)))
  context.setLineDash([period * share, period * (1 - share)])
  context.lineDashOffset = (period * share) / 2
}

/**
 * A faint ring around the last node of a route, which shows where it ends. The target of a drag has
 * a strong ring instead.
 */
export function drawRouteEnd(pen: Pen, { stops, target }: Marks): void {
  const end = stops.length > 1 ? stops.at(-1) : undefined
  const node = end === undefined ? undefined : pen.game.nodes[end]
  if (!node || target !== undefined) return
  const { context, colors, unit } = pen
  context.save()
  context.globalAlpha = FAINT_ROUTE.alpha
  context.strokeStyle = colors.selection
  context.lineWidth = unit * FAINT_ROUTE.width
  traceShape(pen, node.main, centerOf(pen, node.index), radiusOf(node, unit) + unit * 0.09)
  context.stroke()
  context.restore()
}

/**
 * A strong ring around the selected node, and a thin one around those that can come next. The
 * target of a drag gets a strong ring too. Once the drag is charged, the target gets a strong broken
 * ring, and before the drag has a route, all that can be reached do.
 */
export function drawSelection(pen: Pen, { stops, choices, target, charged }: Marks): void {
  const { context, colors, game, unit } = pen
  const [selected] = stops
  context.strokeStyle = colors.selection
  game.nodes.forEach((node, index) => {
    const isChoice = choices.includes(index)
    if (index !== selected && index !== target && !isChoice) return
    const offered = target === undefined && stops.length === 1 && isChoice
    const broken = charged && (index === target || offered)
    const strong = index === selected || index === target || broken
    const radius = radiusOf(node, unit) + unit * 0.09
    context.lineWidth = unit * (strong ? 0.07 : 0.025)
    // A hexagon has sides as long as its radius.
    const length = node.main ? 6 * radius : 2 * Math.PI * radius
    context.setLineDash(broken ? [length / 12, length / 12] : [])
    traceShape(pen, node.main, centerOf(pen, index), radius)
    context.stroke()
  })
  context.setLineDash([])
}

// Draws the board on the canvas. It only reads the state of the session. This file
// decides the order, and each thing has its own file for how it looks, e.g. draw-node.ts.

import { YOU } from '../model/map'
import { canUse, type SessionState, selectedNode, targetOf } from '../session'
import { drawBall, drawSpark } from './draw-ball'
import {
  drawBadge,
  drawCharge,
  drawMainGlow,
  drawNode,
  drawPulse,
  drawRouteEnd,
  drawSelection,
  drawStopSign,
} from './draw-node'
import { drawArrow, drawFingerLine, drawLinks, drawPaths, drawRoute } from './draw-path'
import { drawShield } from './draw-shield'
import type { EffectsState } from './effects'
import type { DrawGlow } from './glow'
import { layoutBoard, type Point } from './layout'
import { type Colors, centerOf, type Marks } from './pen'

export function drawBoard(
  canvas: HTMLCanvasElement,
  colors: Colors,
  state: SessionState,
  effects: EffectsState,
  glow: DrawGlow,
  finger: Point,
): void {
  const context = canvas.getContext('2d')
  const { width, height } = canvas.getBoundingClientRect()
  // A hidden board has no size.
  if (!context || width === 0 || height === 0) return
  fitCanvas(canvas, context, width, height)

  // Nothing of the game is shown, so that nobody can plan during the pause.
  if (state.paused) {
    drawPaused(context, colors, width, height)
    return
  }

  const { game, drag } = state
  const marks = marksOf(state)
  const pen = { context, colors, game, glow, ...layoutBoard(game.nodes, width, height) }
  drawPaths(pen, marks)
  if (marks) {
    drawRoute(pen, marks)
    drawRouteEnd(pen, marks)
  }
  // Below the nodes, so that it starts at the edge of its node.
  if (drag && marks?.target === undefined) {
    drawFingerLine(pen, marks?.stops.at(-1) ?? drag.from, finger)
  }
  game.nodes.forEach((node, index) => {
    if (node.main) drawMainGlow(pen, node, centerOf(pen, index))
  })
  drawLinks(pen)
  for (const shield of game.shields) drawShield(pen, shield)
  // Below the nodes, so that no ball covers a number.
  // The stronger ones on top, so that no small ball covers the number of a big one.
  for (const ball of game.balls.toSorted((a, b) => a.energy - b.energy)) drawBall(pen, ball)
  game.nodes.forEach((node, index) => {
    drawNode(pen, node, centerOf(pen, index))
  })
  for (const pulse of effects.pulses) drawPulse(pen, pulse)
  // Below the arrows, which stay readable on it.
  if (drag) drawCharge(pen, drag.from, drag.charge)
  for (const { index, flow } of game.nodes) {
    if (flow !== null) drawArrow(pen, index, flow)
  }
  if (marks) drawSelection(pen, marks)
  // Above the rings of the selection, as these would cross out the signs.
  game.nodes.forEach((node, index) => {
    drawBadge(pen, node, centerOf(pen, index))
  })
  if (drag?.action === 'store') drawStopSign(pen, drag.from)
  // On top, as balls often meet next to a node. They are too small to reach its number.
  for (const spark of effects.sparks) drawSpark(pen, spark)
}

/**
 * The route of a drag, or without one that of the selected node, and where it can go on. While
 * linking, no route is shown. While casting a shield, these are all nodes that can get it.
 */
function marksOf(state: SessionState): Marks | undefined {
  const { game, selected, mode, drag } = state
  if (mode === 'shield') {
    const choices = [...game.nodes.keys()].filter((index) => game.canShield(YOU, index))
    return { stops: [], choices, charged: false }
  }
  if (selected === undefined) return undefined
  const route = mode === 'link' ? [] : (drag?.route ?? selectedNode(state)?.route ?? [])
  const stops = [selected, ...route]
  // Only a drag goes on from the end of its route. Else, a new route starts at the node.
  const end = (drag && stops.at(-1)) ?? selected
  const choices = game.nodes.flatMap(({ index }) =>
    !stops.includes(index) && canUse(state, end, index) ? [index] : [],
  )
  const target = drag && targetOf(drag)
  return { stops, end, choices, target, charged: drag?.charge === 1 }
}

function drawPaused(
  context: CanvasRenderingContext2D,
  colors: Colors,
  width: number,
  height: number,
): void {
  context.fillStyle = colors.text
  context.font = '700 24px system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('Paused', width / 2, height / 2)
}

/** Gives the canvas one pixel for each pixel of the screen, so that it is sharp, and clears it. */
function fitCanvas(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const ratio = window.devicePixelRatio
  // Setting the size clears the canvas and takes time, so only if it changes.
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio)
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio)
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)
}

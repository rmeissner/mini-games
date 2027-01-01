// Draws the board on the canvas. It only reads the state of the session. This file
// decides the order, and each thing has its own file for how it looks, e.g. draw-node.ts.

import type { SessionState } from '../session'
import { drawNode } from './draw-node'
import { drawPaths } from './draw-path'
import { layoutBoard } from './layout'
import { type Colors, centerOf } from './pen'

export function drawBoard(canvas: HTMLCanvasElement, colors: Colors, state: SessionState): void {
  const context = canvas.getContext('2d')
  const { width, height } = canvas.getBoundingClientRect()
  // A hidden board has no size.
  if (!context || width === 0 || height === 0) return
  fitCanvas(canvas, context, width, height)

  const { game } = state
  const pen = { context, colors, game, ...layoutBoard(game.nodes, width, height) }
  drawPaths(pen)
  game.nodes.forEach((node, index) => {
    drawNode(pen, node, centerOf(pen, index))
  })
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

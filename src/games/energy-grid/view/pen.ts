// What all drawing functions share: the canvas, the colors and the places on the board.

import type { ReadonlyGame } from '../model/game'
import { type Player, YOU } from '../model/level'
import type { DrawGlow } from './glow'
import { type Layout, type Point, radiusOf } from './layout'

interface PlayerColors {
  readonly outline: string
  readonly fill: string
}

export interface Colors {
  readonly background: string
  readonly text: string
  readonly path: string
  readonly neutral: string
  readonly selection: string
  readonly you: PlayerColors
  readonly computer: PlayerColors
}

/** What all drawing functions need. */
export interface Pen extends Layout {
  readonly context: CanvasRenderingContext2D
  readonly colors: Colors
  readonly game: ReadonlyGame
  readonly glow: DrawGlow
}

/** Reads the colors of the themes. The canvas cannot use CSS variables itself. */
export function readColors(element: Element): Colors {
  const style = getComputedStyle(element)
  function read(name: string): string {
    return style.getPropertyValue(name).trim()
  }
  return {
    background: read('--color-background'),
    text: read('--color-text'),
    path: read('--energy-grid-path'),
    neutral: read('--color-border'),
    selection: read('--color-accent-text'),
    you: { outline: read('--energy-grid-you'), fill: read('--energy-grid-you-fill') },
    computer: {
      outline: read('--energy-grid-computer'),
      fill: read('--energy-grid-computer-fill'),
    },
  }
}

export function colorsOf({ colors }: Pen, player: Player): PlayerColors {
  return player === YOU ? colors.you : colors.computer
}

export function centerOf({ centers }: Pen, node: number): Point {
  return centers[node] ?? { x: 0, y: 0 }
}

/** The point on the way from one node to another, this far from the center of the first one. */
export function pointTowards(pen: Pen, from: number, to: number, distance: number): Point {
  const start = centerOf(pen, from)
  const end = centerOf(pen, to)
  const share = distance / Math.hypot(end.x - start.x, end.y - start.y)
  return { x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share }
}

export function radiusAt({ game, unit }: Pen, index: number): number {
  const node = game.nodes[index]
  return node ? radiusOf(node, unit) : 0
}

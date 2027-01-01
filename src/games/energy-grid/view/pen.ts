// What all drawing functions share: the canvas, the colors and the places on the board.

import type { ReadonlyGame } from '../model/game'
import { type Player, YOU } from '../model/level'
import type { Layout, Point } from './layout'

interface PlayerColors {
  readonly outline: string
  readonly fill: string
}

export interface Colors {
  readonly background: string
  readonly text: string
  readonly path: string
  readonly neutral: string
  readonly you: PlayerColors
  readonly computer: PlayerColors
}

/** What all drawing functions need. */
export interface Pen extends Layout {
  readonly context: CanvasRenderingContext2D
  readonly colors: Colors
  readonly game: ReadonlyGame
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

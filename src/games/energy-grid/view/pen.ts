// What all drawing functions share: the canvas, the colors and the places on the board.

import type { Meeting } from '../model/ball'
import type { EnergyKind } from '../model/energy-kind'
import type { ReadonlyGame } from '../model/game'
import { COMPUTER, type Player, SECOND_COMPUTER, WAVES, YOU } from '../model/map'
import { ENERGY_SIGNS } from './energy-signs'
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
  /** By the number of the player. */
  readonly players: Readonly<Record<Player, PlayerColors>>
  /** Those of special energy. */
  readonly kinds: ReadonlyMap<EnergyKind, string>
}

/**
 * How a route looks that letting go does not send along: half transparent, and narrower than one to
 * a target, in units.
 */
export const FAINT_ROUTE = { alpha: 0.5, width: 0.12 }

/** What is marked for the selected node, or while you cast your shield. */
export interface Marks {
  /** The selected node, followed by the route that is shown. Empty for a shield. */
  readonly stops: readonly number[]
  /** Where the route can go on from. */
  readonly end?: number
  /** The nodes that it can go on to, or that can get the shield. */
  readonly choices: readonly number[]
  /** The node that letting go would send or discharge to. */
  readonly target?: number | undefined
  /** Whether the ring of the drag is closed, so that it discharges. */
  readonly charged: boolean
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
  function readPlayer(name: string): PlayerColors {
    return { outline: read(`--energy-grid-${name}`), fill: read(`--energy-grid-${name}-fill`) }
  }
  return {
    background: read('--color-background'),
    text: read('--color-text'),
    path: read('--energy-grid-path'),
    neutral: read('--color-border'),
    selection: read('--color-accent-text'),
    players: {
      [YOU]: readPlayer('you'),
      [COMPUTER]: readPlayer('computer'),
      [SECOND_COMPUTER]: readPlayer('second-computer'),
      [WAVES]: readPlayer('waves'),
    },
    kinds: new Map([...ENERGY_SIGNS].map(([kind, { color }]) => [kind, read(color)])),
  }
}

export function colorsOf({ colors }: Pen, player: Player): PlayerColors {
  const own = colors.players[player]
  if (!own) throw new Error(`No colors for player ${player}`)
  return own
}

/** The middle of a node, or a spawn point, which are numbered after the nodes as in a ball. */
export function centerOf({ centers, spawns }: Pen, place: number): Point {
  return centers[place] ?? spawns[place - centers.length] ?? { x: 0, y: 0 }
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

/** The place on a path. It counts from edge to edge, so that a ball is seen for its whole way. */
export function pointOn(pen: Pen, { from, to, progress }: Meeting): Point {
  const start = pointTowards(pen, from, to, radiusAt(pen, from))
  const end = pointTowards(pen, to, from, radiusAt(pen, to))
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  }
}

/** Draws a sign, e.g. from signs.ts, as wide and high as `size`. */
export function drawSign(
  { context }: Pen,
  path: string,
  center: Point,
  size: number,
  color: string,
): void {
  context.save()
  context.translate(center.x - size / 2, center.y - size / 2)
  // The box of all signs is 24 by 24.
  context.scale(size / 24, size / 24)
  context.fillStyle = color
  context.fill(new Path2D(path))
  context.restore()
}

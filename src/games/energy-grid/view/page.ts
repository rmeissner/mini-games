// Connects the Energy Grid pages of index.html with the game state.

import '../theme.css'
import './energy-grid.css'
import { find } from '../../../dom'
import type { Page } from '../../../router'
import { createSession } from '../session'
import { drawBoard } from './board'
import { listenForTaps } from './input'
import { type Colors, readColors } from './pen'

/** The addresses of the pages. */
const LEVELS_HASH = '#energy-grid'
const LEVEL_HASH = '#energy-grid/level-1'

/** The most seconds per frame, so that the game does not jump after the app was in the background. */
const MAX_FRAME = 0.1

/** Sets up the Energy Grid pages and returns them for the router. */
export function setupEnergyGrid(): Page[] {
  const canvas = find<HTMLCanvasElement>(document, '[data-page="energy-grid-level"] canvas')
  const session = createSession({ onChange: render })
  // Read when the level opens.
  let colors: Colors | undefined
  /** Stops the time. Set only while the level is open. */
  let stop: (() => void) | undefined

  function render(): void {
    if (colors) drawBoard(canvas, colors, session.state)
  }

  /** Starts a new game when the level is opened, and stops it when it is left. */
  function followAddress(): void {
    const open = location.hash === LEVEL_HASH
    if (open === (stop !== undefined)) return
    if (open) {
      colors = readColors(canvas)
      session.start()
      stop = runFrames(session.advance)
    } else {
      stop?.()
      stop = undefined
    }
  }

  listenForTaps(canvas, () => session.state.game.nodes, session.tap)
  // Also when the page gets its size, e.g. after it was shown or the phone was turned.
  new ResizeObserver(render).observe(canvas)
  window.addEventListener('hashchange', followAddress)
  followAddress()

  return [
    { hash: LEVELS_HASH, name: 'energy-grid' },
    { hash: LEVEL_HASH, name: 'energy-grid-level' },
  ]
}

/**
 * Calls onFrame before each frame of the screen, with the seconds since the last one. Returns a
 * function that stops this. Browsers pause the frames while the app is in the background.
 */
function runFrames(onFrame: (seconds: number) => void): () => void {
  let previous: number | undefined
  let request = requestAnimationFrame(frame)
  function frame(now: number): void {
    const seconds = previous === undefined ? 0 : (now - previous) / 1000
    previous = now
    request = requestAnimationFrame(frame)
    onFrame(Math.min(seconds, MAX_FRAME))
  }
  return () => cancelAnimationFrame(request)
}

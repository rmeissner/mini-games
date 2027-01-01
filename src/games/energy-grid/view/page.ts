// Connects the Energy Grid pages of index.html with the game state.

import '../theme.css'
import './energy-grid.css'
import { find, setText } from '../../../dom'
import type { Page } from '../../../router'
import { formatTime } from '../../../time'
import { createSession, type Session, type SessionState, selectedNode } from '../session'
import { drawBoard } from './board'
import { createEffects } from './effects'
import { createGlow } from './glow'
import { listenForDrags } from './input'
import { type Colors, readColors } from './pen'
import { renderResult } from './result'
import { createTypeChoice } from './type-choice'
import { createVibration } from './vibration'

/** The addresses of the pages. */
const LEVELS_HASH = '#energy-grid'
const LEVEL_HASH = '#energy-grid/level-1'

/** The most seconds per frame, so that the game does not jump after the app was in the background. */
const MAX_FRAME = 0.1

/** Sets up the Energy Grid pages and returns them for the router. */
export function setupEnergyGrid(): Page[] {
  const page = find(document, '[data-page="energy-grid-level"]')
  const canvas = find<HTMLCanvasElement>(page, 'canvas')
  const time = find(page, '[role="timer"]')
  const button = find<HTMLButtonElement>(page, '[data-pause]')
  const discharge = find<HTMLButtonElement>(page, '[data-discharge]')
  const upgrade = find<HTMLButtonElement>(page, '[data-upgrade]')
  const link = find<HTMLButtonElement>(page, '[data-link]')
  const dialog = find<HTMLDialogElement>(page, '[data-result]')
  const session = createSession({ onChange: render })
  const fingerAt = listenForDrags(canvas, () => session.state.game.nodes, session)
  const renderTypeChoice = createTypeChoice(find(page, '[data-type-choice]'), session)
  const effects = createEffects(window.matchMedia('(prefers-reduced-motion: reduce)'))
  const vibrate = createVibration()
  const glow = createGlow()
  // Read when the level opens.
  let colors: Colors | undefined
  /** Stops the time. Set only while the level is open. */
  let stop: (() => void) | undefined

  function render(): void {
    effects.follow(session.state)
    vibrate(session.state)
    if (colors) drawBoard(canvas, colors, session.state, effects.state, glow, fingerAt())
    setText(time, formatTime(session.state.time * 1000))
    setText(button, labelOf(session.state))
    renderDischarge(discharge, session.state)
    renderUpgrade(upgrade, session.state)
    renderLink(link, session.state)
    renderResult(dialog, session.state)
    renderTypeChoice(session.state)
  }

  function showFrame(seconds: number): void {
    const { paused, choosing } = session.state
    // The effects stand still whenever the game does.
    const fading = effects.pass(seconds, paused || choosing !== undefined)
    session.advance(seconds)
    // Once the game is over, the session reports nothing, but the effects still fade.
    if (fading && session.state.game.winner !== null) render()
  }

  /** Starts a new game when the level is opened, and stops it when it is left. */
  function followAddress(): void {
    const open = location.hash === LEVEL_HASH
    if (open === (stop !== undefined)) return
    if (open) {
      colors = readColors(canvas)
      session.start()
      stop = runFrames(showFrame)
    } else {
      stop?.()
      stop = undefined
      session.closeResult()
      session.cancelChoice()
    }
  }

  button.addEventListener('click', () => pressButton(session))
  discharge.addEventListener('click', session.toggleDischarge)
  upgrade.addEventListener('click', session.upgrade)
  link.addEventListener('click', session.toggleLink)
  find(dialog, '[data-play-again]').addEventListener('click', session.start)
  // Also closed by Escape and the back gesture of Android.
  dialog.addEventListener('close', session.closeResult)
  // The player comes back to a paused game.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) session.pause()
  })
  // Also when the page gets its size, e.g. after it was shown or the phone was turned.
  new ResizeObserver(render).observe(canvas)
  window.addEventListener('hashchange', followAddress)
  followAddress()

  return [
    { hash: LEVELS_HASH, name: 'energy-grid' },
    { hash: LEVEL_HASH, name: 'energy-grid-level' },
  ]
}

/** Shows whether discharging is on, and whether the button can be used. */
function renderDischarge(button: HTMLButtonElement, state: SessionState): void {
  const discharging = state.mode === 'discharge'
  // While on, it can always be turned off, also if the node has sent its energy meanwhile.
  button.disabled = !discharging && !selectedNode(state)?.canDischarge
  button.setAttribute('aria-pressed', String(discharging))
}

function renderUpgrade(button: HTMLButtonElement, state: SessionState): void {
  button.disabled = !selectedNode(state)?.canUpgrade
}

/** Shown only for a node that can link, and whether linking is on. */
function renderLink(button: HTMLButtonElement, state: SessionState): void {
  button.hidden = !selectedNode(state)?.type.link
  button.setAttribute('aria-pressed', String(state.mode === 'link'))
}

/** What the pause button does now. */
function labelOf({ game, paused }: SessionState): string {
  if (game.winner !== null) return 'Play again'
  return paused ? 'Continue' : 'Pause'
}

function pressButton(session: Session): void {
  const { game, paused } = session.state
  if (game.winner !== null) session.start()
  else if (paused) session.resume()
  else session.pause()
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

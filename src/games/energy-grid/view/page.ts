// Connects the Energy Grid pages of index.html with the game state.

import '../theme.css'
import './energy-grid.css'
import { find, setText } from '../../../dom'
import type { Page } from '../../../router'
import { formatTime } from '../../../time'
import { createArenaMatch } from '../arena'
import type { Match } from '../match'
import type { Difficulty } from '../model/difficulty'
import { DIAMOND } from '../model/map'
import { loadBestWave, loadSavings } from '../model/storage'
import { SURVIVAL_MAP } from '../model/survival-map'
import { createSession, type SessionState, selectedNode } from '../session'
import { createSurvivalMatch } from '../survival'
import { formatAmount } from './amount'
import { drawBoard } from './board'
import { createDifficultyChoice } from './difficulty-choice'
import { createEffects } from './effects'
import { createGlow } from './glow'
import { listenForDrags } from './input'
import { createMapList, ENTRIES, hashOf, openMap } from './map-list'
import { createNextWave } from './next-wave'
import { type Colors, readColors } from './pen'
import { renderResult } from './result'
import { renderShieldButton } from './shield-button'
import { createStorePage } from './store'
import { createTimeControls } from './time-controls'
import { createTypeChoice } from './type-choice'
import { createVibration } from './vibration'

/** The address of the list of maps. */
const MAPS_HASH = '#energy-grid'

const SURVIVAL_HASH = '#energy-grid/survival'

const STORE_HASH = '#energy-grid/power-ups'

/** The most seconds per frame, so that the game does not jump after the app was in the background. */
const MAX_FRAME = 0.1

/** Sets up the Energy Grid pages and returns them for the router. */
export function setupEnergyGrid(): Page[] {
  const page = find(document, '[data-page="energy-grid-game"]')
  const heading = find(page, 'h1')
  const canvas = find<HTMLCanvasElement>(page, 'canvas')
  const time = find(page, '[role="timer"]')
  const upgrade = find<HTMLButtonElement>(page, '[data-upgrade]')
  const link = find<HTMLButtonElement>(page, '[data-link]')
  const shield = find<HTMLButtonElement>(page, '[data-shield]')
  const restart = find<HTMLButtonElement>(page, '[data-restart]')
  const dialog = find<HTMLDialogElement>(page, '[data-result]')
  const startPage = find(document, '[data-page="energy-grid"]')
  const survivalBest = find(startPage, '[data-survival] small')
  const savedEnergy = find(startPage, '[data-power-ups] small')
  const showStore = createStorePage(find(document, '[data-page="energy-grid-power-ups"]'))
  const showBestTimes = createMapList(find(startPage, '[data-maps]'))
  const choice = createDifficultyChoice(find(startPage, '[data-difficulties]'), showBestTimes)
  const session = createSession({ newMatch: () => createArenaMatch(DIAMOND), onChange: render })
  const fingerAt = listenForDrags(canvas, () => session.state.game, session)
  const renderTypeChoice = createTypeChoice(find(page, '[data-type-choice]'), session)
  const renderTimeControls = createTimeControls(find(page, '.time-controls'), session)
  const renderNextWave = createNextWave(find(page, '[data-board]'))
  const effects = createEffects(window.matchMedia('(prefers-reduced-motion: reduce)'))
  const vibrate = createVibration()
  const glow = createGlow()
  // Read when a map opens.
  let colors: Colors | undefined
  /** The address of the open game. */
  let opened: string | undefined
  /** Stops the time. Set only while a map is open. */
  let stop: (() => void) | undefined

  function render(): void {
    effects.follow(session.state)
    vibrate(session.state)
    if (colors) drawBoard(canvas, colors, session.state, effects.state, glow, fingerAt())
    canvas.classList.toggle('paused', session.state.paused)
    setText(time, progressOf(session.state))
    renderTimeControls(session.state)
    renderNextWave(session.state)
    renderUpgrade(upgrade, session.state)
    renderLink(link, session.state)
    renderShieldButton(shield, session.state)
    restart.hidden = session.state.game.winner === null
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

  /** Shows what is saved, which a game or the store may have changed. */
  function showSaved(): void {
    showBestTimes(choice.difficulty)
    const bestWave = loadBestWave()
    setText(survivalBest, bestWave === undefined ? '' : `Best wave ${bestWave}`)
    setText(savedEnergy, formatAmount(loadSavings().energy))
    showStore()
  }

  /** Starts a new game when a map is opened, and stops it when it is left. */
  function followAddress(): void {
    showSaved()
    const { hash } = location
    if (hash === opened) return
    const game = gameAt(hash, choice.difficulty)
    opened = game && hash
    stop?.()
    stop = undefined
    if (game) {
      // Before the router shows the page, which uses it as the title.
      heading.textContent = game.name
      colors = readColors(canvas)
      session.start(game.newMatch)
      stop = runFrames(showFrame)
    } else {
      session.closeResult()
      session.cancelChoice()
    }
  }

  upgrade.addEventListener('click', session.upgrade)
  link.addEventListener('click', session.toggleLink)
  shield.addEventListener('click', session.toggleShield)
  restart.addEventListener('click', () => {
    session.restart()
    // The button that had the focus is hidden now.
    heading.focus()
  })
  find(dialog, '[data-play-again]').addEventListener('click', session.restart)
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
    { hash: MAPS_HASH, name: 'energy-grid' },
    { hash: STORE_HASH, name: 'energy-grid-power-ups' },
    { hash: SURVIVAL_HASH, name: 'energy-grid-game' },
    ...ENTRIES.map((entry) => ({ hash: hashOf(entry), name: 'energy-grid-game' })),
  ]
}

/** The game that an address opens, if it is one of a game. */
function gameAt(
  hash: string,
  difficulty: Difficulty,
): { name: string; newMatch: () => Match } | undefined {
  if (hash === SURVIVAL_HASH) return { name: SURVIVAL_MAP.name, newMatch: createSurvivalMatch }
  const entry = ENTRIES.find((candidate) => hashOf(candidate) === hash)
  if (!entry) return undefined
  const map = openMap(entry)
  return { name: entry.name, newMatch: () => createArenaMatch(map, difficulty) }
}

/** The time played, or in Survival Mode the wave and the time until the next one. */
function progressOf({ time, waves, game }: SessionState): string {
  if (!waves) return formatTime(time * 1000)
  if (game.winner !== null) return `Wave ${waves.number}`
  // Rounded up, so that the wave starts when it gets to 0.
  const left = formatTime(Math.ceil(waves.nextAt - time) * 1000)
  return `Wave ${waves.number} · ${left}`
}

/** Gives its place to "Play again" once the game is over. */
function renderUpgrade(button: HTMLButtonElement, state: SessionState): void {
  button.hidden = state.game.winner !== null
  button.disabled = !selectedNode(state)?.canUpgrade
}

/** Shown only for a node that can link, and whether linking is on. */
function renderLink(button: HTMLButtonElement, state: SessionState): void {
  button.hidden = !selectedNode(state)?.type.link
  button.setAttribute('aria-pressed', String(state.mode === 'link'))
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

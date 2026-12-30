// The selection page: best times, the "Continue" link, and the loading state of a new puzzle.

import { find } from '../../../dom'
import type { Game } from '../model/game'
import type { Difficulty, Puzzle } from '../model/puzzle'
import { formatTime } from '../model/timer'
import type { BestTimes } from '../session'

export const NAMES: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
}

/** Quicker puzzles open without showing the loading state, which would only flash. */
const LOADING_DELAY_MS = 200

export interface SelectionPage {
  /** The difficulty buttons. */
  buttons: HTMLElement[]
  /** Shows the best time of each difficulty on its button, which is also part of its name. */
  showBestTimes(times: BestTimes): void
  showContinue(game: Game): void
  /** Calls `open` with a new puzzle, unless the player cancels or leaves first. */
  generate(button: HTMLElement, open: (puzzle: Puzzle) => void): void
}

export function createSelectionPage(page: HTMLElement): SelectionPage {
  const buttons = [...page.querySelectorAll<HTMLElement>('[data-difficulty]')]
  const resume = find(page, '[data-continue]')
  const levels = find(page, '[data-levels]')
  const cancel = find<HTMLButtonElement>(page, '[data-cancel]')
  const status = find(page, '[role="status"]')
  /** The worker that is generating a puzzle right now. */
  let worker: Worker | undefined
  let delay: ReturnType<typeof setTimeout> | undefined
  /** The difficulty button that was pressed last, which gets the focus back. */
  let pressed: HTMLElement

  /** The best times on the buttons, to leave them alone while nothing changes. */
  let shownTimes: string | undefined

  function showBestTimes(times: BestTimes): void {
    if (JSON.stringify(times) === shownTimes) return
    shownTimes = JSON.stringify(times)
    for (const button of buttons) {
      const difficulty = button.dataset.difficulty as Difficulty
      const time = times[difficulty]
      button.textContent = NAMES[difficulty]
      if (time === undefined) continue
      const best = document.createElement('small')
      best.textContent = `Best ${formatTime(time)}`
      button.append(' ', best)
    }
  }

  function showContinue(game: Game): void {
    resume.hidden = game.solved
    resume.textContent = `Continue (${NAMES[game.difficulty]})`
  }

  function generate(button: HTMLElement, open: (puzzle: Puzzle) => void): void {
    if (worker) return
    pressed = button
    status.textContent = ''
    const from = location.hash
    const current = new Worker(new URL('../model/generator.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker = current
    current.addEventListener('message', (event: MessageEvent<Puzzle>) => {
      // A puzzle that was cancelled or left behind must not replace anything.
      if (worker !== current || location.hash !== from) return
      stop()
      open(event.data)
    })
    current.addEventListener('error', () => {
      if (worker !== current) return
      giveUp('The puzzle could not be created. Please try again.')
    })
    delay = setTimeout(showLoading, LOADING_DELAY_MS)
    current.postMessage(button.dataset.difficulty as Difficulty)
  }

  function showLoading(): void {
    levels.hidden = true
    cancel.hidden = false
    status.textContent = 'Creating your puzzle…'
    cancel.focus()
  }

  /** Ends the worker and the loading state. */
  function stop(): void {
    worker?.terminate()
    worker = undefined
    clearTimeout(delay)
    levels.hidden = false
    cancel.hidden = true
    status.textContent = ''
  }

  /** Returns to the difficulty selection without a puzzle. */
  function giveUp(message = ''): void {
    stop()
    status.textContent = message
    pressed.focus()
  }

  cancel.addEventListener('click', () => giveUp())
  // Leaving the page, e.g. with the back button, cancels too.
  window.addEventListener('hashchange', stop)

  return { buttons, showBestTimes, showContinue, generate }
}

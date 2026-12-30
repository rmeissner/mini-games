// The result screen: a pop-up over the game with the outcome of the final check and what to do
// next. It is a modal <dialog>, so the game behind it cannot be used while it is open.

import { find } from '../../../dom'
import { formatTime } from '../model/timer'
import type { Outcome } from '../session'

export interface ResultScreen {
  dialog: HTMLDialogElement
  /** The "Undo mistakes" button. What it does is up to the caller. */
  undo: HTMLButtonElement
  /** Opens the dialog for a new outcome, and closes it without one. */
  render(outcome: Outcome | undefined): void
}

export function createResultScreen(dialog: HTMLDialogElement): ResultScreen {
  const title = find(dialog, 'h2')
  const text = find(dialog, '#result-text')
  const newGame = find(dialog, 'a')
  const undo = find<HTMLButtonElement>(dialog, '[data-undo-mistakes]')
  const close = find<HTMLButtonElement>(dialog, '[data-close]')
  close.addEventListener('click', () => dialog.close())
  // The key that entered the last number may still be held down. A repeated Enter would press the
  // focused button at once, which preventing its default action stops.
  dialog.addEventListener('keydown', (event) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault()
  })

  /** What the dialog was opened with last. */
  let shown: Outcome | undefined

  function render(outcome: Outcome | undefined): void {
    if (outcome === shown) return
    // Noted first, as opening and closing move the focus, which can lead back here.
    shown = outcome
    if (outcome) show(outcome)
    else dialog.close()
  }

  function show(outcome: Outcome): void {
    title.textContent = outcome.solved ? 'Solved!' : 'Not quite'
    text.replaceChildren(
      ...linesOf(outcome).map((line) => {
        const paragraph = document.createElement('p')
        paragraph.textContent = line
        return paragraph
      }),
    )
    newGame.hidden = !outcome.solved
    undo.hidden = outcome.solved || !outcome.canUndo
    close.textContent = outcome.solved ? 'Show board' : 'Keep playing'
    dialog.showModal()
    // The one button that changes nothing, in case it is pressed by accident.
    close.focus()
  }

  return { dialog, undo, render }
}

/** The text below the title, one entry per line. */
function linesOf({ solved, mistakes, time, best, newBest, counts }: Outcome): string[] {
  const lines = [`Time ${formatTime(time)}`]
  if (!solved) {
    lines.unshift(mistakes === 1 ? '1 number is wrong' : `${mistakes} numbers are wrong`)
  }
  if (newBest) lines.push('New best time!')
  if (solved && !counts) lines.push('Does not count as a best time')
  if (best !== undefined) {
    lines.push(`${newBest ? 'Previous best' : 'Best time'} ${formatTime(best)}`)
  }
  return lines
}

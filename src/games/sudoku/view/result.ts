// The result screen: a pop-up over the game with the outcome of the final check and what to do
// next. It is a modal <dialog>, so the game behind it cannot be used while it is open.

import { find } from '../../../dom'
import { formatTime } from '../model/timer'

/** The outcome of a final check, with all times in milliseconds. */
export interface Outcome {
  solved: boolean
  /** The number of wrong numbers. */
  mistakes: number
  time: number
  /** The best time of the difficulty before this game, if there is one. */
  best?: number
  newBest: boolean
  /** Whether the time can be a best time. */
  counts: boolean
  /** Whether there are changes to undo. */
  canUndo: boolean
}

export interface ResultScreen {
  dialog: HTMLDialogElement
  /** The "Undo mistakes" button. What it does is up to the caller. */
  undo: HTMLButtonElement
  /** Fills in the outcome and opens the dialog. */
  show(outcome: Outcome): void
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

  return { dialog, undo, show }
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

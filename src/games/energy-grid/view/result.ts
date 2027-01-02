// The result dialog: who won and how long it took, or how far you came in Survival Mode. It is a
// modal <dialog>, so the board behind it cannot be used while it is open.

import { find, setText } from '../../../dom'
import { formatTime } from '../../../time'
import { YOU } from '../model/map'
import type { SessionState } from '../session'
import { formatAmount } from './amount'

/** Opens the dialog while the result is to be shown, and closes it otherwise. */
export function renderResult(dialog: HTMLDialogElement, state: SessionState): void {
  if (state.resultOpen === dialog.open) return
  if (!state.resultOpen) {
    dialog.close()
    return
  }
  const { game, time, waves, newBest, previousBest } = state
  const texts = waves
    ? {
        title: `You reached wave ${waves.number}`,
        achieved: `Energy collected: ${formatAmount(game.collected)}`,
        newBest: 'New best wave!',
        best: 'Best wave',
      }
    : {
        title: game.winner === YOU ? 'You won' : 'You lost',
        achieved: `Time ${formatTime(time * 1000)}`,
        newBest: 'New best time!',
        best: 'Best time',
      }
  find(dialog, 'h2').textContent = texts.title
  setText(find(dialog, '[data-achieved]'), texts.achieved)
  setText(find(dialog, '[data-new-best]'), newBest ? texts.newBest : '')
  // The result to compare with, if there is one.
  const best = waves ? previousBest : previousBest && formatTime(previousBest * 1000)
  const label = newBest ? 'Previous best' : texts.best
  setText(find(dialog, '[data-previous-best]'), best === undefined ? '' : `${label} ${best}`)
  find(dialog, '[data-power-ups]').hidden = !waves
  dialog.showModal()
}

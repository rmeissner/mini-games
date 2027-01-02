// The result dialog: who won and how long it took. It is a modal <dialog>, so the board behind it
// cannot be used while it is open.

import { find, setText } from '../../../dom'
import { formatTime } from '../../../time'
import { YOU } from '../model/map'
import type { SessionState } from '../session'

/** Opens the dialog while the result is to be shown, and closes it otherwise. */
export function renderResult(dialog: HTMLDialogElement, state: SessionState): void {
  if (state.resultOpen === dialog.open) return
  if (!state.resultOpen) {
    dialog.close()
    return
  }
  find(dialog, 'h2').textContent = state.game.winner === YOU ? 'You won' : 'You lost'
  setText(find(dialog, '[data-time]'), `Time ${formatTime(state.time * 1000)}`)
  setText(find(dialog, '[data-new-best]'), state.newBest ? 'New best time!' : '')
  setText(find(dialog, '[data-previous-best]'), bestOf(state))
  dialog.showModal()
}

/** The time to compare with, if there is one. */
function bestOf({ newBest, previousBest }: SessionState): string {
  if (previousBest === undefined) return ''
  return `${newBest ? 'Previous best' : 'Best time'} ${formatTime(previousBest * 1000)}`
}

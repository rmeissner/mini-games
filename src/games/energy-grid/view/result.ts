// The result dialog: who won and how long it took. It is a modal <dialog>, so the board behind it
// cannot be used while it is open.

import { find } from '../../../dom'
import { formatTime } from '../../../time'
import { YOU } from '../model/level'
import type { SessionState } from '../session'

/** Opens the dialog while the result is to be shown, and closes it otherwise. */
export function renderResult(dialog: HTMLDialogElement, state: SessionState): void {
  if (state.resultOpen === dialog.open) return
  if (!state.resultOpen) {
    dialog.close()
    return
  }
  find(dialog, 'h2').textContent = state.game.winner === YOU ? 'You won' : 'You lost'
  find(dialog, 'p').textContent = `Time ${formatTime(state.time * 1000)}`
  dialog.showModal()
}

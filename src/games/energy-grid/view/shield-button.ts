// The round button for your shield. It fills up from the bottom until the shield can be cast again.

import { find, setText } from '../../../dom'
import { formatTime } from '../../../time'
import { SHIELD } from '../model/shield'
import { type SessionState, yourShield } from '../session'

export function renderShieldButton(button: HTMLButtonElement, state: SessionState): void {
  const shield = yourShield(state)
  const wait = shield?.wait ?? 0
  button.hidden = !shield?.isUnlocked
  button.disabled = !shield?.isReady || state.paused || state.game.winner !== null
  button.setAttribute('aria-pressed', String(state.mode === 'shield'))
  button.style.setProperty('--charge', `${((1 - wait / SHIELD.every) * 100).toFixed(1)}%`)
  // A started second counts, so that it does not say 0:00 while you still have to wait.
  setText(find(button, '[data-wait]'), wait > 0 ? formatTime(Math.ceil(wait) * 1000) : '')
}

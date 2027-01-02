// The two icon buttons above the board: one to pause, and one to play and change the speed.

import { find } from '../../../dom'
import { SPEEDS } from '../model/speed'
import type { Session, SessionState } from '../session'

/** Connects the buttons with the session, and returns a function that shows a state on them. */
export function createTimeControls(
  controls: HTMLElement,
  session: Session,
): (state: SessionState) => void {
  const pause = find<HTMLButtonElement>(controls, '[data-pause]')
  const play = find<HTMLButtonElement>(controls, '[data-play]')
  const triangles = [...play.querySelectorAll('svg')]

  pause.addEventListener('click', () => {
    if (session.state.paused) session.resume()
    else session.pause()
  })
  play.addEventListener('click', session.play)

  return ({ game, paused, speed }) => {
    pause.disabled = game.winner !== null
    play.disabled = game.winner !== null
    pause.setAttribute('aria-pressed', String(paused))
    play.setAttribute('aria-label', paused ? 'Continue' : `Speed: ${speed}`)
    // One for slow, two for normal and three for fast.
    const shown = Object.keys(SPEEDS).indexOf(speed) + 1
    triangles.forEach((triangle, index) => {
      triangle.toggleAttribute('hidden', index >= shown)
    })
  }
}

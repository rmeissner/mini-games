// A short vibration each time a drag reaches a node that it can use, so that you feel it also
// where your finger covers the board.

import type { SessionState } from '../session'

/** Long enough to feel, and short enough not to disturb. */
const MILLISECONDS = 10

/** Returns a function that vibrates if the drag has reached a node since its last call. */
export function createVibration(): (session: SessionState) => void {
  /** The node that the drag was at. */
  let reached: number | undefined
  return ({ drag }) => {
    const node = drag?.route.at(-1)
    // The types say that it is always there, but iPhones and some desktop browsers lack it.
    if (node !== undefined && node !== reached) navigator.vibrate?.(MILLISECONDS)
    reached = node
  }
}

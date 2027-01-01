// A short vibration each time a drag reaches a node that it can use, and once its ring is closed,
// so that you feel it also where your finger covers the board.

import { type SessionState, targetOf } from '../session'

/** Long enough to feel, and short enough not to disturb. */
const MILLISECONDS = 10

/** Returns a function that vibrates if the drag has got further since its last call. */
export function createVibration(): (session: SessionState) => void {
  /** The target of the drag. */
  let reached: number | undefined
  /** Whether the ring of the drag was closed. */
  let charged = false
  return ({ drag }) => {
    const node = drag && targetOf(drag)
    const closed = drag?.charge === 1
    // The types say that it is always there, but iPhones and some desktop browsers lack it.
    if ((node !== undefined && node !== reached) || (closed && !charged)) {
      navigator.vibrate?.(MILLISECONDS)
    }
    reached = node
    charged = closed
  }
}

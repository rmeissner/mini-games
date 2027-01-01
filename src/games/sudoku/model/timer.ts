// Measures the time played. It is derived from the moment the timer was started, so it does not
// drift, and it uses a monotonic clock, so changing the device time does not matter.

export interface Timer {
  /** The time played in milliseconds. */
  time(): number
  /** Starts or stops counting. Asking for what it does already changes nothing. */
  setRunning(running: boolean): void
}

export function createTimer(played: number, now: () => number = monotonicNow): Timer {
  /** When counting started, undefined while paused. */
  let since: number | undefined

  function time(): number {
    return since === undefined ? played : played + now() - since
  }

  function setRunning(running: boolean): void {
    if (running === (since !== undefined)) return
    if (!running) played = time()
    since = running ? now() : undefined
  }

  return { time, setRunning }
}

function monotonicNow(): number {
  return performance.now()
}

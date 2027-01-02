// How fast the game runs. The rules are the same at each speed.

export type Speed = 'slow' | 'normal' | 'fast'

/** The seconds of game time in a real second. */
export const SPEEDS: Readonly<Record<Speed, number>> = { slow: 0.7, normal: 1, fast: 1.2 }

/** The next faster speed, or the slowest after the fastest. */
export function nextSpeed(speed: Speed): Speed {
  if (speed === 'slow') return 'normal'
  return speed === 'normal' ? 'fast' : 'slow'
}

/** Whether a value, e.g. from storage, names a speed. */
export function isSpeed(value: unknown): value is Speed {
  return typeof value === 'string' && Object.hasOwn(SPEEDS, value)
}

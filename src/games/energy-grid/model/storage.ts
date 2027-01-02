// Keeps the chosen difficulty, the speed and the best results on the device. Storage can be
// unavailable, full or hold anything, so none of these functions throws: without it, nothing is
// there after a restart.

import { type Difficulty, isDifficulty } from './difficulty'
import { isSpeed, type Speed } from './speed'

const KEY = 'energy-grid-difficulty'
const SPEED_KEY = 'energy-grid-speed'
const BEST_KEY = 'energy-grid-best-times'
const WAVE_KEY = 'energy-grid-best-wave'

/** The difficulty that was chosen last, or else normal. */
export function loadDifficulty(): Difficulty {
  try {
    const saved = localStorage.getItem(KEY)
    return isDifficulty(saved) ? saved : 'normal'
  } catch {
    return 'normal'
  }
}

export function saveDifficulty(difficulty: Difficulty): void {
  try {
    localStorage.setItem(KEY, difficulty)
  } catch {
    // It still holds until the app is closed.
  }
}

/** The speed that was used last, or else normal. */
export function loadSpeed(): Speed {
  try {
    const saved = localStorage.getItem(SPEED_KEY)
    return isSpeed(saved) ? saved : 'normal'
  } catch {
    return 'normal'
  }
}

export function saveSpeed(speed: Speed): void {
  try {
    localStorage.setItem(SPEED_KEY, speed)
  } catch {
    // It still holds until the app is closed.
  }
}

/** The fastest win in whole seconds, or undefined if there is none. */
export function loadBestTime(map: string, difficulty: Difficulty): number | undefined {
  const time = loadBestTimes()[keyOf(map, difficulty)]
  return typeof time === 'number' && Number.isFinite(time) && time >= 0 ? time : undefined
}

/**
 * Saves the seconds of a win if they beat the best time, counted in whole seconds as shown.
 * Returns whether they were saved as the new best time.
 */
export function saveBestTime(map: string, difficulty: Difficulty, seconds: number): boolean {
  const whole = Math.floor(seconds)
  if (whole >= (loadBestTime(map, difficulty) ?? Infinity)) return false
  try {
    const times = { ...loadBestTimes(), [keyOf(map, difficulty)]: whole }
    localStorage.setItem(BEST_KEY, JSON.stringify(times))
    return true
  } catch {
    return false
  }
}

/** The number of the last wave in the best run of Survival Mode, or undefined if there is none. */
export function loadBestWave(): number | undefined {
  try {
    const wave = Number(localStorage.getItem(WAVE_KEY))
    return Number.isSafeInteger(wave) && wave > 0 ? wave : undefined
  } catch {
    return undefined
  }
}

/** Saves the last wave of a run if it beats the best one. Returns whether it was saved. */
export function saveBestWave(wave: number): boolean {
  if (wave <= (loadBestWave() ?? 0)) return false
  try {
    localStorage.setItem(WAVE_KEY, String(wave))
    return true
  } catch {
    return false
  }
}

/** All best times as they were saved, so the values are still to be checked. */
function loadBestTimes(): Readonly<Record<string, unknown>> {
  try {
    const saved = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}')
    return typeof saved === 'object' && !Array.isArray(saved) ? (saved ?? {}) : {}
  } catch {
    return {}
  }
}

function keyOf(map: string, difficulty: Difficulty): string {
  return `${map}/${difficulty}`
}

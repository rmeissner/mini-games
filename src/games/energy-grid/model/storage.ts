// Keeps what the player chose on the device. Storage can be unavailable, full or hold anything, so
// none of these functions throws: without it, nothing is there after a restart.

import { type Difficulty, isDifficulty } from './difficulty'

const KEY = 'energy-grid-difficulty'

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

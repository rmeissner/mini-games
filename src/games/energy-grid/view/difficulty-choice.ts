// The choice of the difficulty on the start page of Energy Grid.

import { type Difficulty, isDifficulty } from '../model/difficulty'
import { loadDifficulty, saveDifficulty } from '../model/storage'

export interface DifficultyChoice {
  /** The one that is chosen now. */
  readonly difficulty: Difficulty
}

/**
 * Shows the difficulty of last time as chosen, and then follows and saves the choice. Calls onChange
 * after each change.
 */
export function createDifficultyChoice(
  fieldset: HTMLElement,
  onChange?: (difficulty: Difficulty) => void,
): DifficultyChoice {
  const state = { difficulty: loadDifficulty() }
  for (const input of fieldset.querySelectorAll('input')) {
    input.checked = input.value === state.difficulty
    input.addEventListener('change', () => {
      if (!isDifficulty(input.value)) return
      state.difficulty = input.value
      saveDifficulty(input.value)
      onChange?.(input.value)
    })
  }
  return state
}

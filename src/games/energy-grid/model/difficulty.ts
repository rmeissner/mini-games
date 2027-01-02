// How good the computer plays. It never gets more energy than you, or other rules.

export type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme'

/** How the computer plays. */
export interface Strategy {
  /** The seconds of game time between its moves. */
  readonly moveEvery: number
  /** Its nodes save energy until this level, besides the main node. */
  readonly saveUntilLevel: number
  /** Whether nodes behind the front send over it, or else only to the next node. */
  readonly usesRoutes: boolean
}

/**
 * In simulated games, each one wins at least 7 of 10 against the one before, on all maps that are the
 * same for two players.
 */
export const STRATEGIES: Readonly<Record<Difficulty, Strategy>> = {
  easy: { moveEvery: 4, saveUntilLevel: 2, usesRoutes: false },
  normal: { moveEvery: 2, saveUntilLevel: 2, usesRoutes: true },
  hard: { moveEvery: 2, saveUntilLevel: 3, usesRoutes: true },
  extreme: { moveEvery: 1, saveUntilLevel: 3, usesRoutes: true },
}

/** Whether a value, e.g. from storage, names a difficulty. */
export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && Object.hasOwn(STRATEGIES, value)
}

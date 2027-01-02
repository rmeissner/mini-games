// What the player can do in the store: buy power-ups, and give all of them back.

import { buyPowerUp, type PowerUpId, returnPowerUps, type Savings } from './model/power-ups'
import { loadSavings, saveSavings } from './model/storage'

export interface Store {
  /** What you have now. A run adds to it too. */
  readonly savings: Savings
  /** Does nothing if you have too little energy, or reached the limit. */
  buy(id: PowerUpId): void
  /** Takes back all power-ups and returns the energy that they cost. */
  reset(): void
}

/** Calls onChange after each action. */
export function createStore(onChange?: () => void): Store {
  function change(savings: Savings): void {
    saveSavings(savings)
    onChange?.()
  }

  return {
    get savings() {
      return loadSavings()
    },
    buy: (id) => change(buyPowerUp(loadSavings(), id)),
    reset: () => change(returnPowerUps(loadSavings())),
  }
}

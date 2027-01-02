// The arena: you play on a map against computers, and the fastest win counts.

import type { Match, Outcome } from './match'
import { moveComputer } from './model/computer'
import { type Difficulty, STRATEGIES } from './model/difficulty'
import { Game } from './model/game'
import { COMPUTERS, type GameMap, YOU } from './model/map'
import { loadBestTime, saveBestTime } from './model/storage'

export function createArenaMatch(map: GameMap, difficulty: Difficulty = 'normal'): Match {
  const game = new Game(map)
  const strategy = STRATEGIES[difficulty]
  let nextTurn = strategy.moveEvery

  function takeTurn(): void {
    for (const computer of COMPUTERS) moveComputer(game, computer, strategy)
    nextTurn += strategy.moveEvery
  }

  function finish(seconds: number): Outcome {
    const previousBest = loadBestTime(map.id, difficulty)
    const newBest = game.winner === YOU && saveBestTime(map.id, difficulty, seconds)
    return { newBest, previousBest }
  }

  return {
    game,
    get nextTurn() {
      return nextTurn
    },
    takeTurn,
    finish,
  }
}

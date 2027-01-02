// Survival Mode: waves come in without an end, and the number of the last one counts.

import type { Match, Outcome, WaveProgress } from './match'
import { Game } from './model/game'
import { loadBestWave, saveBestWave } from './model/storage'
import { SURVIVAL_MAP } from './model/survival-map'
import { createWave, WAVE, type WaveBall } from './model/waves'

export interface SurvivalMatch extends Match {
  readonly waves: WaveProgress
}

/** Random numbers are from 0 to below 1. */
export function createSurvivalMatch(random: () => number = Math.random): SurvivalMatch {
  const game = new Game(SURVIVAL_MAP, random)
  let next = createNext(1)
  let waves: WaveProgress = { number: 0, nextAt: WAVE.every, nextSpawns: spawnsOf(next) }
  /** The balls of started waves that have not come in yet, with the game time at which they do. */
  let waiting: readonly { readonly at: number; readonly ball: WaveBall }[] = []

  function createNext(number: number): readonly WaveBall[] {
    return createWave(number, game.spawns.length, random)
  }

  function nextTurn(): number {
    return Math.min(waves.nextAt, ...waiting.map(({ at }) => at))
  }

  /** Starts the next wave if it is time, and lets all balls come in that are due. */
  function takeTurn(): void {
    const now = nextTurn()
    if (now === waves.nextAt) startWave()
    for (const { at, ball } of waiting) {
      if (at <= now) game.spawn(ball.spawn, ball.energy, ball.speed)
    }
    waiting = waiting.filter(({ at }) => at > now)
  }

  function startWave(): void {
    const { nextAt } = waves
    const number = waves.number + 1
    waiting = [...waiting, ...next.map((ball) => ({ at: nextAt + ball.delay, ball }))]
    next = createNext(number + 1)
    waves = { number, nextAt: nextAt + WAVE.every, nextSpawns: spawnsOf(next) }
  }

  function finish(): Outcome {
    const previousBest = loadBestWave()
    return { newBest: saveBestWave(waves.number), previousBest }
  }

  return {
    game,
    get nextTurn() {
      return nextTurn()
    },
    get waves() {
      return waves
    },
    takeTurn,
    finish,
  }
}

function spawnsOf(wave: readonly WaveBall[]): readonly number[] {
  return [...new Set(wave.map(({ spawn }) => spawn))]
}

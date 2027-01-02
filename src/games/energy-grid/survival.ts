// Survival Mode: waves come in without an end, and the number of the last one counts.

import type { Match, Outcome, WaveProgress } from './match'
import { Game } from './model/game'
import { withPowerUps } from './model/power-ups'
import { loadBestWave, loadSavings, saveBestWave, saveSavings } from './model/storage'
import { SURVIVAL_MAP } from './model/survival-map'
import { createWave, WAVE, type WaveBall } from './model/waves'

export interface SurvivalMatch extends Match {
  readonly waves: WaveProgress
}

/** You play with the power-ups that you have saved. Random numbers are from 0 to below 1. */
export function createSurvivalMatch(random: () => number = Math.random): SurvivalMatch {
  const game = new Game(withPowerUps(SURVIVAL_MAP, loadSavings().powerUps), random)
  let next = createNext(2)
  // The first wave starts right away.
  let waves: WaveProgress = { number: 1, nextAt: WAVE.every, nextSpawns: spawnsOf(next) }
  /** The balls of started waves that have not come in yet, with the game time at which they do. */
  let waiting = comingIn(createNext(1), 0)
  /** How much of the collected energy is saved already. */
  let saved = 0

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
    waiting = [...waiting, ...comingIn(next, nextAt)]
    next = createNext(number + 1)
    waves = { number, nextAt: nextAt + WAVE.every, nextSpawns: spawnsOf(next) }
    saveCollected()
  }

  /** Also during the game, so that leaving it costs at most the energy of the last wave. */
  function saveCollected(): void {
    const collected = Math.floor(game.collected)
    const savings = loadSavings()
    saveSavings({ ...savings, energy: savings.energy + collected - saved })
    saved = collected
  }

  function finish(): Outcome {
    saveCollected()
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

/** A ball of a wave, with the game time at which it comes in. */
interface ComingBall {
  readonly at: number
  readonly ball: WaveBall
}

function comingIn(wave: readonly WaveBall[], start: number): readonly ComingBall[] {
  return wave.map((ball) => ({ at: start + ball.delay, ball }))
}

function spawnsOf(wave: readonly WaveBall[]): readonly number[] {
  return [...new Set(wave.map(({ spawn }) => spawn))]
}

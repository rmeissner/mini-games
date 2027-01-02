// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NO_POWER_UPS } from './power-ups'
import {
  loadBestTime,
  loadBestWave,
  loadDifficulty,
  loadSavings,
  loadSpeed,
  saveBestTime,
  saveBestWave,
  saveDifficulty,
  saveSavings,
  saveSpeed,
} from './storage'

describe('storage', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('starts with normal', () => {
    expect(loadDifficulty()).toBe('normal')
  })

  it('loads the saved difficulty', () => {
    saveDifficulty('extreme')

    expect(loadDifficulty()).toBe('extreme')
  })

  it.each(['', 'expert', 'toString'])('ignores the unknown difficulty "%s"', (saved) => {
    saveDifficulty('hard')
    localStorage.setItem(localStorage.key(0) as string, saved)

    expect(loadDifficulty()).toBe('normal')
  })

  it('loads the saved speed, or else normal', () => {
    expect(loadSpeed()).toBe('normal')

    saveSpeed('fast')
    expect(loadSpeed()).toBe('fast')
    // Each has its own place.
    expect(loadDifficulty()).toBe('normal')
  })

  it.each(['', 'faster', 'toString'])('ignores the unknown speed "%s"', (saved) => {
    saveSpeed('slow')
    localStorage.setItem(localStorage.key(0) as string, saved)

    expect(loadSpeed()).toBe('normal')
  })

  it('replaces a best time only with a faster one of the same map and difficulty', () => {
    expect(loadBestTime('diamond', 'easy')).toBeUndefined()

    expect(saveBestTime('diamond', 'easy', 90.9)).toBe(true)
    expect(saveBestTime('diamond', 'hard', 200)).toBe(true)
    expect(saveBestTime('intro', 'easy', 60)).toBe(true)
    // Shown as the same time.
    expect(saveBestTime('diamond', 'easy', 90.1)).toBe(false)
    expect(saveBestTime('diamond', 'easy', 89.9)).toBe(true)

    expect(loadBestTime('diamond', 'easy')).toBe(89)
    expect(loadBestTime('diamond', 'hard')).toBe(200)
    expect(loadBestTime('intro', 'easy')).toBe(60)
  })

  it.each(['', 'null', '[]', '5', '{"diamond/easy":"1"}', '{"diamond/easy":-1}'])(
    'replaces the broken best times %s',
    (saved) => {
      localStorage.setItem('energy-grid-best-times', saved)

      expect(loadBestTime('diamond', 'easy')).toBeUndefined()
      expect(saveBestTime('diamond', 'easy', 90)).toBe(true)
      expect(loadBestTime('diamond', 'easy')).toBe(90)
    },
  )

  it('replaces the best wave only with a later one', () => {
    expect(loadBestWave()).toBeUndefined()
    expect(saveBestWave(0)).toBe(false)
    expect(saveBestWave(12)).toBe(true)
    expect(saveBestWave(12)).toBe(false)
    expect(loadBestWave()).toBe(12)
  })

  it.each(['', 'null', '-1', '2.5', 'Infinity'])('replaces the broken best wave "%s"', (saved) => {
    localStorage.setItem('energy-grid-best-wave', saved)

    expect(loadBestWave()).toBeUndefined()
    expect(saveBestWave(1)).toBe(true)
  })

  it('keeps the collected energy and the power-ups', () => {
    expect(loadSavings()).toEqual({ energy: 0, powerUps: NO_POWER_UPS })
    const savings = { energy: 340, powerUps: { ...NO_POWER_UPS, capacity: 3 } }
    saveSavings(savings)

    expect(loadSavings()).toEqual(savings)
  })

  it.each([
    ['', 0, {}],
    ['null', 0, {}],
    ['{"energy":-1,"powerUps":[]}', 0, {}],
    ['{"energy":"5","powerUps":{"capacity":2.5,"armor":1}}', 0, { armor: 1 }],
    ['{"energy":5,"powerUps":{"castLevel":9,"other":1}}', 5, { castLevel: 4 }],
  ])('replaces only what is broken in the savings %s', (saved, energy, powerUps) => {
    localStorage.setItem('energy-grid-savings', saved)

    expect(loadSavings()).toEqual({ energy, powerUps: { ...NO_POWER_UPS, ...powerUps } })
  })

  it('does without storage', () => {
    vi.stubGlobal('localStorage', undefined)

    expect(() => saveDifficulty('hard')).not.toThrow()
    expect(loadDifficulty()).toBe('normal')
    expect(() => saveSpeed('fast')).not.toThrow()
    expect(loadSpeed()).toBe('normal')
    expect(saveBestTime('diamond', 'easy', 90)).toBe(false)
    expect(loadBestTime('diamond', 'easy')).toBeUndefined()
    expect(saveBestWave(12)).toBe(false)
    expect(loadBestWave()).toBeUndefined()
    expect(() => saveSavings({ energy: 1, powerUps: NO_POWER_UPS })).not.toThrow()
    expect(loadSavings().energy).toBe(0)
  })
})

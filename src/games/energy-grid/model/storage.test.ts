// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadBestTime, loadDifficulty, saveBestTime, saveDifficulty } from './storage'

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

  it('does without storage', () => {
    vi.stubGlobal('localStorage', undefined)

    expect(() => saveDifficulty('hard')).not.toThrow()
    expect(loadDifficulty()).toBe('normal')
    expect(saveBestTime('diamond', 'easy', 90)).toBe(false)
    expect(loadBestTime('diamond', 'easy')).toBeUndefined()
  })
})

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDifficulty, saveDifficulty } from './storage'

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

  it('does without storage', () => {
    vi.stubGlobal('localStorage', undefined)

    expect(() => saveDifficulty('hard')).not.toThrow()
    expect(loadDifficulty()).toBe('normal')
  })
})

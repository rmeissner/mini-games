// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../index.html?raw'
import { setupBuildInfo } from './build-info'

const COMMIT = 'cb81d6c0123456789abcdef0123456789abcdef0'

describe('build info', () => {
  const button = () => document.querySelector<HTMLButtonElement>('[data-build]')

  beforeEach(() => {
    vi.useFakeTimers()
    // In the time zone of the device, as it is shown.
    vi.setSystemTime(new Date(2027, 0, 2, 12, 45))
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    document.body.innerHTML = page.body.innerHTML
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the short commit and the age', () => {
    setupBuildInfo({ commit: COMMIT, time: Date.now() - 2 * 3_600_000 })
    expect(button()?.textContent).toBe('Build cb81d6c · 2 hours ago')
  })

  it('shows the date after a tap, and the age after another one', () => {
    setupBuildInfo({ commit: COMMIT, time: Date.now() })
    button()?.click()
    expect(button()?.textContent).toBe('Build cb81d6c · Jan 2, 2027, 12:45')
    button()?.click()
    expect(button()?.textContent).toBe('Build cb81d6c · just now')
  })

  it.each([
    ['a game', () => window.dispatchEvent(new Event('hashchange'))],
    ['the background', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('updates the age on the way back from %s', (_, comeBack) => {
    setupBuildInfo({ commit: COMMIT, time: Date.now() })
    vi.advanceTimersByTime(5 * 60_000)
    comeBack()
    expect(button()?.textContent).toBe('Build cb81d6c · 5 minutes ago')
  })

  it('is set by Vite', () => {
    setupBuildInfo()
    expect(button()?.textContent).toMatch(/^Build ([0-9a-f]{7}|unknown) · /)
  })
})

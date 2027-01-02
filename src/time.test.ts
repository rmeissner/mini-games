import { describe, expect, it } from 'vitest'
import { formatAge, formatTime } from './time'

describe('time', () => {
  it.each([
    [0, '0:00'],
    [999, '0:00'],
    [250_000, '4:10'],
    [3_599_999, '59:59'],
    [3_600_000, '1:00:00'],
    [36_062_000, '10:01:02'],
  ])('formats %i ms as %s', (milliseconds, text) => {
    expect(formatTime(milliseconds)).toBe(text)
  })

  it.each([
    [-5_000, 'just now'],
    [59_999, 'just now'],
    [60_000, '1 minute ago'],
    [3_599_999, '59 minutes ago'],
    [3_600_000, '1 hour ago'],
    [86_399_999, '23 hours ago'],
    [86_400_000, '1 day ago'],
    [90 * 86_400_000, '90 days ago'],
  ])('formats an age of %i ms as %s', (milliseconds, text) => {
    expect(formatAge(milliseconds)).toBe(text)
  })
})

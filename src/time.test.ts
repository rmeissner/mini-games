import { describe, expect, it } from 'vitest'
import { formatTime } from './time'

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
})

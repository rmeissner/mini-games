import { expect, it } from 'vitest'
import { formatAmount } from './amount'

it.each([
  [0, '0'],
  [999.9, '999'],
  [1000, '1k'],
  [1299, '1.2k'],
  [12_345, '12.3k'],
  [123_456, '123k'],
  [999_999, '999k'],
  [1_250_000, '1.2M'],
])('shows %d as %s', (energy, text) => {
  expect(formatAmount(energy)).toBe(text)
})

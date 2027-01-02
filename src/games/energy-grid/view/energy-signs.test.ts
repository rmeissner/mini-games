import { expect, it } from 'vitest'
import { ORDINARY, SPECIAL } from '../model/energy-kind'
import { ENERGY_SIGNS } from './energy-signs'

it('has a name, a sign and a color of its own for each kind of special energy', () => {
  const signs = Object.values(SPECIAL).map((kind) => ENERGY_SIGNS.get(kind))

  for (const part of ['name', 'path', 'color'] as const) {
    expect(new Set(signs.map((sign) => sign?.[part])).size).toBe(Object.keys(SPECIAL).length)
  }
  expect(signs).not.toContain(undefined)
  expect(ENERGY_SIGNS.has(ORDINARY)).toBe(false)
})

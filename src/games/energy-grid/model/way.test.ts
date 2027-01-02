import { describe, expect, it } from 'vitest'
import type { Path } from './map'
import { shortestWay } from './way'

/** Two equally short ways from 0 to 3, a longer one over 4 and 5, and 6 on its own. */
const PATHS: readonly Path[] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 3],
  [0, 4],
  [4, 5],
  [5, 3],
]

describe('shortest way', () => {
  it.each([
    [0, [1, 3]],
    [0.99, [2, 3]],
  ])('chooses between equally short ways with the random number %d', (random, way) => {
    expect(shortestWay(PATHS, 0, 3, () => random)).toEqual(way)
  })

  it('is empty to the node itself, and to one that is not connected', () => {
    expect(shortestWay(PATHS, 3, 3, () => 0)).toEqual([])
    expect(shortestWay(PATHS, 0, 6, () => 0)).toEqual([])
  })
})

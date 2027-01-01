import { describe, expect, it } from 'vitest'
import { nearestNode } from './input'

const CENTERS = [
  { x: 100, y: 100 },
  { x: 140, y: 100 },
]

describe('energy grid taps', () => {
  it.each([
    ['on a node', 100, 100, 0],
    ['next to a node', 82, 112, 0],
    ['between two nodes, closer to the second', 121, 100, 1],
    ['away from all nodes', 100, 123, null],
  ])('finds the node for a tap %s', (_, x, y, node) => {
    expect(nearestNode({ x, y }, CENTERS, 22)).toBe(node)
  })
})

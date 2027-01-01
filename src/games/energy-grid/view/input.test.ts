import { describe, expect, it } from 'vitest'
import { nearestNode, nodesAlong } from './input'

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

describe('energy grid drags', () => {
  it.each([
    ['away from all nodes', 100, 160, 100, 130, [null]],
    ['into a node', 60, 100, 100, 100, [null, 0]],
    ['across both nodes', 60, 100, 200, 100, [null, 0, null, 1, null]],
    ['across both nodes backwards', 200, 100, 60, 100, [null, 1, null, 0, null]],
    ['that does not move', 140, 100, 140, 100, [1]],
  ])('finds the nodes on a way %s, in order', (_, fromX, fromY, toX, toY, nodes) => {
    const way = nodesAlong({ x: fromX, y: fromY }, { x: toX, y: toY }, CENTERS, 15)

    expect(way.filter((node, step) => step === 0 || node !== way[step - 1])).toEqual(nodes)
  })
})

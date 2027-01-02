import { describe, expect, it } from 'vitest'
import { type MapNode, YOU } from './map'
import { EnergyNode } from './node'
import { SURVIVAL_MAP } from './survival-map'
import { shortestWay } from './way'

const { nodes, paths, spawns = [] } = SURVIVAL_MAP
const MAIN = 9

describe('survival map', () => {
  it('is a hexagon with your main node in the middle, and only neutral nodes around it', () => {
    const rows = [0, 1, 2, 3, 4].map((row) => nodes.filter((node) => node.row === row).length)

    expect(rows).toEqual([3, 4, 5, 4, 3])
    expect(nodes[MAIN]).toMatchObject({ column: 2, row: 2, main: true, owner: YOU })
    expect(nodes.filter(({ owner }) => owner === null)).toHaveLength(18)
  })

  it('connects each node to all nodes around it', () => {
    const counts = nodes.map((_, index) => paths.filter((path) => path.includes(index)).length)

    // 6 corners, 6 nodes between them, and the 7 inner ones.
    expect(counts.toSorted()).toEqual([
      ...Array(6).fill(3),
      ...Array(6).fill(4),
      ...Array(7).fill(6),
    ])
    expect(paths).toHaveLength(42)
  })

  it('has a spawn point outside of each border node, two paths from the main node', () => {
    expect(spawns).toHaveLength(12)
    expect(new Set(spawns.map(({ node }) => node)).size).toBe(12)
    for (const { node } of spawns) {
      expect(shortestWay(paths, node, MAIN, () => 0)).toHaveLength(2)
    }
  })

  it('has its spawn points clockwise, the first one above the middle', () => {
    expect(spawns[0]).toEqual({ column: 2, row: -1, node: 1 })
    expect(spawns.map(({ node }) => node)).toEqual([1, 2, 6, 11, 15, 18, 17, 16, 12, 7, 3, 0])
  })

  it('has no level cap, also for the types that a node can become', () => {
    for (const { type } of nodes) {
      for (const { maxLevel } of [type, ...type.choices]) expect(maxLevel).toBe(Infinity)
    }
  })

  it('has a main node whose levels count less above level 5, unlike those of other nodes', () => {
    /** What each level adds to the capacity, compared to the first level. */
    function capacitiesOf(index: number): number[] {
      const place = nodes[index] as MapNode
      const node = new EnergyNode({ ...place, owner: YOU }, 6)
      const capacities: number[] = []
      for (let level = 1; level <= 7; level++) {
        capacities.push(node.capacity / node.type.capacity)
        node.receive(YOU, node.capacity)
        node.upgrade(node.type.choices[0])
      }
      return capacities
    }

    expect(capacitiesOf(MAIN)).toEqual([1, 2, 3, 4, 5, 5.25, 5.5])
    expect(capacitiesOf(0)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
})

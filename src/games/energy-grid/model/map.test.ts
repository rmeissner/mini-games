import { describe, expect, it } from 'vitest'
import {
  COMPUTER,
  choicesOf,
  DIAMOND,
  type GameMap,
  MAPS,
  type MapNode,
  type Path,
  YOU,
} from './map'

const { nodes, paths } = DIAMOND

/** The index of the node at the same place on the other side of the board. */
function mirrored(index: number): number {
  const node = nodes[index] as MapNode
  const lastRow = Math.max(...nodes.map((other) => other.row))
  return nodes.findIndex(
    (other) => other.column === node.column && other.row === lastRow - node.row,
  )
}

function sorted(list: readonly Path[]): string[] {
  return list.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`).sort()
}

describe.each(MAPS)('$name', ({ nodes, paths }) => {
  it('has paths only between its nodes, and none twice', () => {
    for (const [a, b] of paths) {
      expect(nodes[a]).toBeDefined()
      expect(nodes[b]).toBeDefined()
      expect(a).not.toBe(b)
    }
    expect(new Set(sorted(paths)).size).toBe(paths.length)
  })

  it('lets every node be reached', () => {
    const reached = new Set([0])
    // A set also visits what is added to it during the loop.
    for (const index of reached) {
      for (const [a, b] of paths) {
        if (a === index) reached.add(b)
        if (b === index) reached.add(a)
      }
    }

    expect(reached.size).toBe(nodes.length)
  })

  it('gives each player one main node, and nothing else', () => {
    const owned = nodes.filter((node) => node.owner !== null)
    const players = owned.map(({ owner }) => owner)

    expect(owned.every(({ main }) => main)).toBe(true)
    expect(new Set(players).size).toBe(players.length)
    expect(players).toEqual(expect.arrayContaining([YOU, COMPUTER]))
  })

  it('lets all but the main nodes choose a type with their own values', () => {
    for (const { main, type } of nodes) {
      expect(type.kind).toBe('basic')
      expect(type.choices).toEqual(main ? [] : choicesOf(type))
    }
  })
})

describe('the diamond', () => {
  it('is the same for both sides', () => {
    const swapped = { [YOU]: COMPUTER, [COMPUTER]: YOU }

    nodes.forEach((node, index) => {
      const owner = node.owner === null ? null : swapped[node.owner]
      expect(nodes[mirrored(index)]).toEqual({ ...node, owner, row: expect.any(Number) })
    })
    const mirroredPaths = paths.map(([a, b]): Path => [mirrored(a), mirrored(b)])
    expect(sorted(mirroredPaths)).toEqual(sorted(paths))
  })

  it('offers a defense node first, and the others without armor', () => {
    const base = (nodes[1] as MapNode).type

    expect(choicesOf(base)).toEqual([
      { ...base, kind: 'defense', choices: [] },
      { ...base, kind: 'cannon', armor: 0, dischargeSpeed: 3, choices: [] },
      {
        ...base,
        kind: 'shield',
        armor: 0,
        production: base.production / 2,
        shield: true,
        choices: [],
      },
      { ...base, kind: 'link', armor: 0, link: true, choices: [] },
    ])
  })
})

it('looks the same from all three main nodes of 3 way', () => {
  const map = MAPS.find(({ id }) => id === 'three-way') as GameMap
  // Turned by one player. Each node is at the index of the one that takes its place.
  const turned = [1, 9, 3, 4, 2, 5, 7, 8, 6, 0]
  const turnedPaths = map.paths.map(([a, b]): Path => [turned[a] as number, turned[b] as number])

  expect(sorted(turnedPaths)).toEqual(sorted(map.paths))
  map.nodes.forEach(({ main, type, energy }, index) => {
    expect(map.nodes[turned[index] as number]).toMatchObject({ main, type, energy })
  })
})

it('has maps with different ids', () => {
  expect(new Set(MAPS.map(({ id }) => id)).size).toBe(MAPS.length)
})

import { describe, expect, it } from 'vitest'
import { moveComputer } from './computer'
import { STRATEGIES } from './difficulty'
import { Game } from './game'
import { COMPUTER, type GameMap, type MapNode, type Path, YOU } from './map'
import { generateMap } from './map-generator'

/** Random numbers that are the same in every run. */
function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

const GENERATED_MAPS = Array.from({ length: 300 }, (_, index) =>
  generateMap(createRandom(1000 + index * 7919)),
)

/** The ends of a path. */
function endsOf({ nodes }: GameMap, [a, b]: Path): [MapNode, MapNode] {
  return [nodes[a] as MapNode, nodes[b] as MapNode]
}

/** Positive if the point is on one side of the line, negative on the other, and 0 on it. */
function side(from: MapNode, to: MapNode, point: MapNode): number {
  return (
    (to.column - from.column) * (point.row - from.row) -
    (to.row - from.row) * (point.column - from.column)
  )
}

function distanceToPath(from: MapNode, to: MapNode, point: MapNode): number {
  const [x, y] = [to.column - from.column, to.row - from.row]
  const along = ((point.column - from.column) * x + (point.row - from.row) * y) / (x * x + y * y)
  const nearest = Math.min(1, Math.max(0, along))
  return Math.hypot(from.column + nearest * x - point.column, from.row + nearest * y - point.row)
}

/** A text that is the same for two maps if they look the same. Mirrored swaps the two halves. */
function describeMap(map: GameMap, mirrored: boolean): string[] {
  const lastRow = Math.max(...map.nodes.map(({ row }) => row))
  const swapped = new Map([
    [YOU, COMPUTER],
    [COMPUTER, YOU],
  ])
  function place({ column, row }: MapNode): string {
    return `${column}/${mirrored ? lastRow - row : row}`
  }
  const nodes = map.nodes.map((node) => {
    const owner = mirrored && node.owner !== null ? swapped.get(node.owner) : node.owner
    return `${place(node)} ${owner} ${node.main} ${node.energy} ${node.type.capacity}`
  })
  const paths = map.paths.map((path) => endsOf(map, path).map(place).sort().join(' - '))
  return [...nodes, ...paths].sort()
}

describe('generated maps', () => {
  it('have two halves with a main node and 2 to 4 others, and 2 to 4 nodes between them', () => {
    const sizes = GENERATED_MAPS.map(({ nodes }) => {
      const middleRow = Math.max(...nodes.map(({ row }) => row)) / 2
      const upper = nodes.filter(({ row }) => row < middleRow)
      expect(nodes.filter(({ main }) => main)).toHaveLength(2)
      expect(upper.filter(({ main }) => main)).toHaveLength(1)
      return { half: upper.length - 1, middle: nodes.filter(({ row }) => row === middleRow).length }
    })

    expect(new Set(sizes.map(({ half }) => half))).toEqual(new Set([2, 3, 4]))
    expect(new Set(sizes.map(({ middle }) => middle))).toEqual(new Set([2, 3, 4]))
  })

  it('connect each node in the middle to both halves', () => {
    for (const map of GENERATED_MAPS) {
      const middleRow = Math.max(...map.nodes.map(({ row }) => row)) / 2
      const ends = map.paths.map((path) => endsOf(map, path))
      for (const node of map.nodes.filter(({ row }) => row === middleRow)) {
        const rows = ends
          .filter((pair) => pair.includes(node))
          .flat()
          .map(({ row }) => row)
        expect(rows).toContain(middleRow - 1)
        expect(rows).toContain(middleRow + 1)
      }
    }
  })

  it('are the same for both sides', () => {
    for (const map of GENERATED_MAPS)
      expect(describeMap(map, true)).toEqual(describeMap(map, false))
  })

  it('let every node be reached, by paths that are there once', () => {
    for (const { nodes, paths } of GENERATED_MAPS) {
      const reached = new Set([0])
      // A set also visits what is added to it during the loop.
      for (const index of reached) {
        for (const [a, b] of paths) {
          if (a === index) reached.add(b)
          if (b === index) reached.add(a)
        }
      }
      expect(reached.size).toBe(nodes.length)
      expect(new Set(paths.map((path) => [...path].sort().join())).size).toBe(paths.length)
    }
  })

  it('have no paths that cross each other', () => {
    for (const map of GENERATED_MAPS) {
      for (const path of map.paths) {
        for (const other of map.paths) {
          const [a, b] = endsOf(map, path)
          const [c, d] = endsOf(map, other)
          const crossing = side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
          expect(crossing).toBe(false)
        }
      }
    }
  })

  it('have no paths over other nodes', () => {
    for (const map of GENERATED_MAPS) {
      for (const path of map.paths) {
        const [from, to] = endsOf(map, path)
        for (const node of map.nodes) {
          // The radius of a node is 0.3.
          if (node !== from && node !== to)
            expect(distanceToPath(from, to, node)).toBeGreaterThan(0.4)
        }
      }
    }
  })

  it('start at the left of the board', () => {
    for (const { nodes } of GENERATED_MAPS) {
      expect(Math.min(...nodes.map(({ column }) => column))).toBe(0)
    }
  })

  it('differ', () => {
    const different = new Set(GENERATED_MAPS.map((map) => describeMap(map, false).join()))
    expect(different.size).toBeGreaterThan(100)
  })

  it.each(Object.entries(STRATEGIES))(
    'are won by the computer on %s if you do nothing',
    (_, strategy) => {
      for (const map of GENERATED_MAPS.slice(0, 20)) {
        const game = new Game(map)
        for (let second = 0; second < 240 && game.winner === null; second++) {
          if (second % strategy.moveEvery === 0) moveComputer(game, COMPUTER, strategy)
          game.advance(1)
        }
        expect(game.winner).toBe(COMPUTER)
      }
    },
  )
})

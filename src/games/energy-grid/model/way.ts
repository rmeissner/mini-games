// Finds the way of a wave through the grid.

import type { Path } from './map'

/**
 * The nodes of a shortest way from one node to another, without the first one. Where several ways
 * are equally short, each step is chosen by chance, with a random number from 0 to below 1.
 */
export function shortestWay(
  paths: readonly Path[],
  from: number,
  to: number,
  random: () => number,
): readonly number[] {
  const distances = distancesTo(paths, to)
  const way: number[] = []
  let node = from
  while (node !== to) {
    const left = distances.get(node) ?? 0
    const closer = neighborsOf(paths, node).filter((next) => distances.get(next) === left - 1)
    const next = closer[Math.floor(random() * closer.length)]
    // The two are not connected.
    if (next === undefined) return []
    way.push(next)
    node = next
  }
  return way
}

/** How many paths each node is away from this one. */
function distancesTo(paths: readonly Path[], to: number): ReadonlyMap<number, number> {
  const distances = new Map([[to, 0]])
  // A map also visits what is added to it during the loop.
  for (const [node, distance] of distances) {
    for (const next of neighborsOf(paths, node)) {
      if (!distances.has(next)) distances.set(next, distance + 1)
    }
  }
  return distances
}

function neighborsOf(paths: readonly Path[], node: number): number[] {
  return paths.flatMap(([a, b]) => (a === node ? [b] : b === node ? [a] : []))
}

// The list of maps on the start page of Energy Grid: a link for each map, with its best time.

import { setText } from '../../../dom'
import { formatTime } from '../../../time'
import type { Difficulty } from '../model/difficulty'
import { type GameMap, MAPS } from '../model/map'
import { GENERATED, generateMap } from '../model/map-generator'
import { loadBestTime } from '../model/storage'

/** What the list needs to know of a map. */
type Entry = Pick<GameMap, 'id' | 'name'>

/** All that can be chosen, in the order of the list. */
export const ENTRIES: readonly Entry[] = [...MAPS, GENERATED]

/** The address of a map. */
export function hashOf(entry: Entry): string {
  return `#energy-grid/${entry.id}`
}

/** The map to play on. For Generated, this is a new one each time. */
export function openMap(entry: Entry): GameMap {
  return MAPS.find((map) => map === entry) ?? generateMap()
}

/** Fills the list. Returns a function that shows the best times on a difficulty. */
export function createMapList(list: HTMLElement): (difficulty: Difficulty) => void {
  const bestTimes = ENTRIES.map((entry) => {
    const link = document.createElement('a')
    link.className = 'button'
    link.href = hashOf(entry)
    const best = document.createElement('small')
    link.append(entry.name, ' ', best)
    const item = document.createElement('li')
    item.append(link)
    list.append(item)
    return { entry, best }
  })

  return (difficulty) => {
    for (const { entry, best } of bestTimes) {
      const time = loadBestTime(entry.id, difficulty)
      setText(best, time === undefined ? '' : `Best ${formatTime(time * 1000)}`)
    }
  }
}

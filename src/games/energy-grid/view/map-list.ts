// The list of maps on the start page of Energy Grid: a link for each map, with its best time.

import { setText } from '../../../dom'
import { formatTime } from '../../../time'
import type { Difficulty } from '../model/difficulty'
import { type GameMap, MAPS } from '../model/map'
import { loadBestTime } from '../model/storage'

/** The address of a map. */
export function hashOf(map: GameMap): string {
  return `#energy-grid/${map.id}`
}

/** Fills the list. Returns a function that shows the best times on a difficulty. */
export function createMapList(list: HTMLElement): (difficulty: Difficulty) => void {
  const bestTimes = MAPS.map((map) => {
    const link = document.createElement('a')
    link.className = 'button'
    link.href = hashOf(map)
    const best = document.createElement('small')
    link.append(map.name, ' ', best)
    const item = document.createElement('li')
    item.append(link)
    list.append(item)
    return { map, best }
  })

  return (difficulty) => {
    for (const { map, best } of bestTimes) {
      const time = loadBestTime(map.id, difficulty)
      setText(best, time === undefined ? '' : `Best ${formatTime(time * 1000)}`)
    }
  }
}

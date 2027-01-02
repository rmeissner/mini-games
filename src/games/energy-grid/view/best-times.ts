// The best times on the start page of Energy Grid, next to the names of the maps.

import { setText } from '../../../dom'
import { formatTime } from '../../../time'
import type { Difficulty } from '../model/difficulty'
import { loadBestTime } from '../model/storage'

/** Shows the best time on the difficulty for each map. */
export function renderBestTimes(page: HTMLElement, difficulty: Difficulty): void {
  for (const element of page.querySelectorAll<HTMLElement>('[data-best]')) {
    const time = loadBestTime(element.dataset.best ?? '', difficulty)
    setText(element, time === undefined ? '' : `Best ${formatTime(time * 1000)}`)
  }
}

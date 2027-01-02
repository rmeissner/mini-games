// The line at the bottom of the start page that tells which version of the app is running.

import { find, setText } from './dom'
import { formatAge } from './time'

/** Set by vite.config.ts. The time is in milliseconds since 1970. */
declare const __BUILD__: { commit: string; time: number }

const DATE_FORMAT = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
  hourCycle: 'h23',
})

/** Shows the commit and the age of the build. A tap shows the date instead, and the next one goes back. */
export function setupBuildInfo(build = __BUILD__): void {
  const button = find(document, '[data-build]')
  let showsDate = false

  function render(): void {
    const time = showsDate ? DATE_FORMAT.format(build.time) : formatAge(Date.now() - build.time)
    setText(button, `Build ${build.commit.slice(0, 7)} · ${time}`)
  }

  button.addEventListener('click', () => {
    showsDate = !showsDate
    render()
  })
  // The age has changed when the page is shown again: from a game, or from the background.
  window.addEventListener('hashchange', render)
  document.addEventListener('visibilitychange', render)
  render()
}

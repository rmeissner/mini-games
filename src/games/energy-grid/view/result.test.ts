// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import { Game } from '../model/game'
import { DIAMOND } from '../model/map'
import type { SessionState } from '../session'
import { renderResult } from './result'

it.each([
  ['the first win', true, undefined, ['Time 1:15', 'New best time!', '']],
  ['a faster win', true, 80, ['Time 1:15', 'New best time!', 'Previous best 1:20']],
  ['a slower win', false, 60, ['Time 1:15', '', 'Best time 1:00']],
])('shows the times of %s', (_, newBest, previousBest, lines) => {
  document.body.innerHTML = new DOMParser().parseFromString(indexHtml, 'text/html').body.innerHTML
  const dialog = find<HTMLDialogElement>(document, '[data-result]')
  const state: SessionState = {
    game: new Game(DIAMOND),
    mode: 'send',
    time: 75.5,
    paused: false,
    speed: 'normal',
    resultOpen: true,
    newBest,
    previousBest,
    meetings: [],
  }

  renderResult(dialog, state)

  expect([...dialog.querySelectorAll('p')].map(({ textContent }) => textContent)).toEqual(lines)
})

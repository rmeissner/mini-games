// The kinds of energy of the next wave, in the top right corner of the board. Their names and what
// they do are only shown in a tooltip, as the corner has no room for them.

import { find } from '../../../dom'
import type { WaveProgress } from '../match'
import type { EnergyKind } from '../model/energy-kind'
import type { SessionState } from '../session'
import { ENERGY_SIGNS, type EnergySign, ORDINARY_SIGN } from './energy-signs'

/** Returns a function that shows the next wave, if the game has waves. */
export function createNextWave(board: HTMLElement): (state: SessionState) => void {
  const button = find<HTMLButtonElement>(board, '[data-next-wave]')
  const tooltip = find(board, '[data-next-kinds]')
  /** What is shown now. */
  let shown: WaveProgress['nextKinds'] | undefined

  function open(isOpen: boolean): void {
    tooltip.hidden = !isOpen
    button.setAttribute('aria-expanded', String(isOpen))
  }

  button.addEventListener('click', () => open(tooltip.hidden === true))
  // A touch anywhere else closes it, and still does what it does there.
  document.addEventListener('pointerdown', ({ target }) => {
    if (!button.contains(target as Node)) open(false)
  })
  document.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape') open(false)
  })

  return ({ waves, game }) => {
    const kinds = game.winner === null ? waves?.nextKinds : undefined
    // It is called for each frame, but the kinds only change with a wave.
    if (kinds === shown) return
    shown = kinds
    button.hidden = !kinds
    if (!kinds) open(false)
    const signs = (kinds ?? []).map(signOf)
    button.innerHTML = signs.map(iconOf).join('')
    tooltip.innerHTML = signs
      .map(
        (sign) =>
          `<li>${iconOf(sign)}<span>${sign.name}</span><small>${sign.description}</small></li>`,
      )
      .join('')
  }
}

function signOf(kind: EnergyKind): EnergySign {
  return ENERGY_SIGNS.get(kind) ?? ORDINARY_SIGN
}

/** A ball with the sign, as on the board. Only decoration, as the tooltip has the name. */
function iconOf({ path, color }: EnergySign): string {
  return `<svg viewBox="-10 -10 44 44" aria-hidden="true" style="color: var(${color})"><circle cx="12" cy="12" r="22" /><path d="${path}" /></svg>`
}

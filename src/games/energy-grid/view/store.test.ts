// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import { NO_POWER_UPS, POWER_UP_IDS, type PowerUpId, type PowerUps } from '../model/power-ups'
import { loadSavings, saveSavings } from '../model/storage'
import { createStorePage } from './store'

describe('store', () => {
  let page: HTMLElement

  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = new DOMParser().parseFromString(indexHtml, 'text/html').body.innerHTML
    page = find(document, '[data-page="energy-grid-power-ups"]')
  })

  function open(energy: number, powerUps: Partial<PowerUps> = {}): void {
    saveSavings({ energy, powerUps: { ...NO_POWER_UPS, ...powerUps } })
    createStorePage(page)()
  }

  function buttonFor(id: PowerUpId): HTMLButtonElement {
    return find<HTMLButtonElement>(page, `[data-power-up="${id}"]`)
  }

  function textsOf(id: PowerUpId): (string | null)[] {
    return [...buttonFor(id).children].map(({ textContent }) => textContent)
  }

  it('offers every power-up once', () => {
    open(0)
    const offered = [...page.querySelectorAll<HTMLElement>('[data-power-up]')].map(
      ({ dataset }) => dataset.powerUp,
    )

    expect(offered.sort()).toEqual([...POWER_UP_IDS].sort())
  })

  it('buys a power-up, and shows the next one', () => {
    open(600)
    expect(textsOf('capacity')).toEqual(['Capacity', '+10%', '500'])

    buttonFor('capacity').click()

    expect(loadSavings()).toEqual({ energy: 100, powerUps: { ...NO_POWER_UPS, capacity: 1 } })
    expect(find(page, '[data-energy]').textContent).toBe('100')
    expect(textsOf('capacity')).toEqual(['Capacity', '+10% → +20%', '1.1k'])
    expect(buttonFor('capacity').disabled).toBe(true)
  })

  it('returns all energy with Reset, which is shown only if there is something to return', () => {
    open(600)
    const reset = find(page, '[data-reset-power-ups]')
    expect(reset.hidden).toBe(true)

    buttonFor('capacity').click()
    expect(reset.hidden).toBe(false)
    reset.click()

    expect(loadSavings()).toEqual({ energy: 600, powerUps: NO_POWER_UPS })
    expect(textsOf('capacity')).toEqual(['Capacity', '+10%', '500'])
    expect(reset.hidden).toBe(true)
  })

  it('shows what is less, and the limit', () => {
    open(1e6, { castEvery: 2, castLevel: 4, shieldLevel: 1 })

    expect(textsOf('castEvery')[1]).toBe('−6 s → −9 s')
    expect(textsOf('shieldLevel')[1]).toBe('+1 level → +2 levels')
    expect(textsOf('castLevel').slice(1)).toEqual(['−4 levels', 'Max'])
    expect(buttonFor('castLevel').disabled).toBe(true)
    expect(buttonFor('castEvery').disabled).toBe(false)
  })
})

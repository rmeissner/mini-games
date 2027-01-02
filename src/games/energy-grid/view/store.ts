// The page of the store: a button for each power-up, which buys it with the collected energy.

import { createButton, find, setText } from '../../../dom'
import { POWER_UPS, type PowerUpId, priceOf, type Savings } from '../model/power-ups'
import { createStore } from '../store'
import { formatAmount } from './amount'

/** How a power-up is called, and how its effect is written. */
interface Offer {
  readonly id: PowerUpId
  readonly name: string
  /** Less is better for some values. */
  readonly sign?: '+' | '−'
  readonly unit?: '%' | ' s' | ' level'
}

interface Group {
  readonly title: string
  readonly offers: readonly Offer[]
}

const GROUPS: readonly Group[] = [
  {
    title: 'All towers',
    offers: [
      { id: 'capacity', name: 'Capacity' },
      { id: 'production', name: 'Production' },
      { id: 'sending', name: 'Sending' },
      { id: 'kept', name: 'Energy after capture' },
      { id: 'upgradeCost', name: 'Upgrade cost', sign: '−' },
    ],
  },
  {
    title: 'Main tower',
    offers: [
      { id: 'castLasts', name: 'Shield duration', unit: ' s' },
      { id: 'castEvery', name: 'Shield recharge', sign: '−', unit: ' s' },
      { id: 'castLevel', name: 'Level needed for shield', sign: '−', unit: ' level' },
    ],
  },
  { title: 'Defense', offers: [{ id: 'armor', name: 'Armor' }] },
  {
    title: 'Cannon',
    offers: [
      { id: 'ballSpeed', name: 'Ball speed' },
      { id: 'dischargeSpeed', name: 'Discharge speed' },
    ],
  },
  { title: 'Shield', offers: [{ id: 'shieldLevel', name: 'Strength', unit: ' level' }] },
  { title: 'Link', offers: [{ id: 'linkBoost', name: 'Boost' }] },
]

/** Fills the page of the store. Returns a function that shows what you have now. */
export function createStorePage(page: HTMLElement): () => void {
  const store = createStore(render)
  const energy = find(page, '[data-energy]')
  const buttons = new Map<Offer, HTMLButtonElement>()
  for (const { title, offers } of GROUPS) {
    const heading = document.createElement('h2')
    heading.textContent = title
    const menu = document.createElement('div')
    menu.className = 'menu'
    for (const offer of offers) {
      const button = createButton('')
      button.dataset.powerUp = offer.id
      button.innerHTML = `<span>${offer.name}</span><small></small><span data-price></span>`
      button.addEventListener('click', () => buy(offer.id))
      buttons.set(offer, button)
      menu.append(button)
    }
    page.append(heading, menu)
  }

  const reset = createButton('secondary', 'Reset power-ups')
  reset.dataset.resetPowerUps = ''
  reset.addEventListener('click', () => {
    store.reset()
    // The button is hidden now, and the list is shown from its start.
    find(page, 'h1').focus()
    window.scrollTo(0, 0)
  })
  page.append(reset)

  function buy(id: PowerUpId): void {
    store.buy(id)
    // A disabled button would lose the focus to nowhere.
    if (buttonOf(id)?.disabled) find(page, 'h1').focus()
  }

  function buttonOf(id: PowerUpId): HTMLButtonElement | undefined {
    return [...buttons].find(([offer]) => offer.id === id)?.[1]
  }

  function render(): void {
    const { savings } = store
    setText(energy, formatAmount(savings.energy))
    reset.hidden = Object.values(savings.powerUps).every((count) => count === 0)
    for (const [offer, button] of buttons) renderOffer(button, offer, savings)
  }

  return render
}

function renderOffer(button: HTMLButtonElement, offer: Offer, { energy, powerUps }: Savings): void {
  const count = powerUps[offer.id]
  const price = priceOf(powerUps, offer.id)
  button.disabled = price === null || price > energy
  // What you have, and what you get.
  const effects = [
    count > 0 && effectOf(offer, count),
    price !== null && effectOf(offer, count + 1),
  ]
  setText(find(button, 'small'), effects.filter(Boolean).join(' → '))
  setText(find(button, '[data-price]'), price === null ? 'Max' : formatAmount(price))
}

/** What this many of a power-up change, e.g. "+30%". */
function effectOf({ id, sign = '+', unit = '%' }: Offer, count: number): string {
  const amount = count * POWER_UPS[id].step
  if (unit === '%') return `${sign}${Math.round(amount * 100)}%`
  return `${sign}${amount}${unit}${unit === ' level' && amount > 1 ? 's' : ''}`
}

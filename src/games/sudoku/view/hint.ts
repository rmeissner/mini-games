// The hint panel of the game page, which takes the place of the other controls while it is open.

import { find } from '../../../dom'
import type { Advice } from '../session'
import { positionOf } from './board'

export interface HintPanel {
  /** The "Show mistakes", "Undo mistakes" and "Close" buttons. What they do is up to the caller. */
  showMistakes: HTMLButtonElement
  undoMistakes: HTMLButtonElement
  closeButton: HTMLButtonElement
  /**
   * Opens the panel for new advice, and closes it without one. Returns whether it has closed just
   * now.
   */
  render(advice: Advice | undefined): boolean
}

export function createHintPanel(panel: HTMLElement): HintPanel {
  const title = find(panel, 'h2')
  const list = find(panel, 'ol')
  const showMistakes = find<HTMLButtonElement>(panel, '[data-show-mistakes]')
  // It takes the place of "Show mistakes".
  const undoMistakes = find<HTMLButtonElement>(panel, '[data-reset]')
  const closeButton = find<HTMLButtonElement>(panel, '[data-close-hint]')

  /** The advice that the panel shows. */
  let shown: Advice | undefined

  function render(advice: Advice | undefined): boolean {
    if (advice === shown) return false
    shown = advice
    if (advice) show(advice)
    else panel.hidden = true
    return !advice
  }

  function show(advice: Advice): void {
    title.textContent = titleOf(advice)
    list.replaceChildren(
      ...(advice.next?.deductions ?? []).map((deduction) => {
        const item = document.createElement('li')
        item.textContent = deduction
        return item
      }),
    )
    panel.hidden = false
    // The list may still be scrolled down from the hint before.
    list.scrollTop = 0
    showMistakes.hidden = !advice.offerShowMistakes
    undoMistakes.hidden = !advice.offerUndoMistakes
  }

  return { showMistakes, undoMistakes, closeButton, render }
}

/** The next number, or why none can be given. */
function titleOf({ next, mistakes }: Advice): string {
  if (next) return `${positionOf(next.cell)} is ${next.digit}`
  if (mistakes === 0) return 'No hint found'
  if (mistakes === 1) return '1 number is wrong. Correct it first.'
  return `${mistakes} numbers are wrong. Correct them first.`
}

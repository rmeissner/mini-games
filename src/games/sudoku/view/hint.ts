// The hint panel of the game page, which takes the place of the other controls while it is open.

import { find } from '../../../dom'
import type { Advice } from '../session'
import { positionOf } from './board'

export interface HintPanel {
  /** The "Show mistakes", "Undo mistakes" and "Close" buttons. What they do is up to the caller. */
  showMistakes: HTMLButtonElement
  undoMistakes: HTMLButtonElement
  closeButton: HTMLButtonElement
  /** The buttons that lead to the previous and the next step. */
  back: HTMLButtonElement
  forward: HTMLButtonElement
  /**
   * Opens the panel for new advice, and closes it without one. Returns whether it has closed just
   * now.
   */
  render(advice: Advice | undefined): boolean
}

export function createHintPanel(panel: HTMLElement): HintPanel {
  const title = find(panel, 'h2')
  const text = find(panel, 'p')
  const showMistakes = find<HTMLButtonElement>(panel, '[data-show-mistakes]')
  // It takes the place of "Show mistakes".
  const undoMistakes = find<HTMLButtonElement>(panel, '[data-reset]')
  const closeButton = find<HTMLButtonElement>(panel, '[data-close-hint]')
  const back = find<HTMLButtonElement>(panel, '[data-back-step]')
  const forward = find<HTMLButtonElement>(panel, '[data-next-step]')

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
    const steps = advice.next?.steps ?? []
    text.textContent = steps[advice.step]?.text ?? ''
    text.hidden = steps.length === 0
    panel.hidden = false
    // At the first and the last step they are only disabled, so that no other button moves under
    // the finger.
    back.hidden = steps.length < 2
    forward.hidden = steps.length < 2
    back.disabled = advice.step === 0
    forward.disabled = advice.step === steps.length - 1
    showMistakes.hidden = !advice.offerShowMistakes
    undoMistakes.hidden = !advice.offerUndoMistakes
  }

  return { showMistakes, undoMistakes, closeButton, back, forward, render }
}

/** The outcome of a check, the next number at the last step, or why none can be given. */
function titleOf({ next, isCheck, step, mistakes }: Advice): string {
  if (next && step < next.steps.length - 1) return `Step ${step + 1} of ${next.steps.length}`
  if (next) return `${positionOf(next.cell)} is ${next.digit}`
  if (mistakes === 0) return isCheck ? 'No mistakes so far' : 'No hint found'
  if (isCheck) return mistakes === 1 ? '1 number is wrong' : `${mistakes} numbers are wrong`
  if (mistakes === 1) return '1 number is wrong. Correct it first.'
  return `${mistakes} numbers are wrong. Correct them first.`
}

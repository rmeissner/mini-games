// The hint panel of the game page, which takes the place of the other controls while it is open.

import { find } from '../../../dom'

export interface HintContent {
  title: string
  /** How to find the number, one step per entry. */
  deductions: readonly string[]
  offerShowMistakes: boolean
  offerUndoMistakes: boolean
}

export interface HintPanel {
  /** The "Show mistakes", "Undo mistakes" and "Close" buttons. What they do is up to the caller. */
  showMistakes: HTMLButtonElement
  undoMistakes: HTMLButtonElement
  closeButton: HTMLButtonElement
  isOpen(): boolean
  /** Fills in the content and opens the panel. */
  show(content: HintContent): void
  close(): void
}

export function createHintPanel(panel: HTMLElement): HintPanel {
  const title = find(panel, 'h2')
  const list = find(panel, 'ol')
  const showMistakes = find<HTMLButtonElement>(panel, '[data-show-mistakes]')
  // It takes the place of "Show mistakes".
  const undoMistakes = find<HTMLButtonElement>(panel, '[data-reset]')
  const closeButton = find<HTMLButtonElement>(panel, '[data-close-hint]')

  function isOpen(): boolean {
    return !panel.hidden
  }

  function show(content: HintContent): void {
    title.textContent = content.title
    list.replaceChildren(
      ...content.deductions.map((deduction) => {
        const item = document.createElement('li')
        item.textContent = deduction
        return item
      }),
    )
    panel.hidden = false
    // The list may still be scrolled down from the hint before.
    list.scrollTop = 0
    showMistakes.hidden = !content.offerShowMistakes
    undoMistakes.hidden = !content.offerUndoMistakes
  }

  function close(): void {
    panel.hidden = true
  }

  return { showMistakes, undoMistakes, closeButton, isOpen, show, close }
}

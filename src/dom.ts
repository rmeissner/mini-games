/** Like querySelector, but for elements that index.html must have. */
export function find<T extends HTMLElement = HTMLElement>(parent: ParentNode, selector: string): T {
  const element = parent.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

export function createButton(className: string, text = ''): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.textContent = text
  return button
}

/** How long a button has to be held for a long press, in milliseconds. */
const LONG_PRESS = 500

/** Runs the action when the button is held. Letting go is then no click. */
export function onLongPress(button: HTMLButtonElement, action: () => void): void {
  let timer: number | undefined
  let wasLong = false

  button.addEventListener('pointerdown', (event) => {
    // Only the main button of a mouse. Touches have the same number.
    if (event.button !== 0) return
    clearTimeout(timer)
    wasLong = false
    timer = window.setTimeout(() => {
      wasLong = true
      action()
    }, LONG_PRESS)
  })
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) {
    button.addEventListener(type, () => clearTimeout(timer))
  }
  // Some touch screens open a menu when something is held.
  button.addEventListener('contextmenu', (event) => event.preventDefault())
  // Capturing makes this come before the other listeners of the button.
  button.addEventListener(
    'click',
    (event) => {
      // A dialog can swallow the click after a long press. The next one may then be of the keyboard,
      // which has no count of clicks, and must not be lost.
      if (wasLong && event.detail > 0) event.stopImmediatePropagation()
      wasLong = false
    },
    { capture: true },
  )
}

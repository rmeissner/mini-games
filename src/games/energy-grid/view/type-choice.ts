// The pop-up to choose what a node becomes with its first upgrade. It is a modal <dialog>, so the
// board behind it cannot be used while it is open.

import { find } from '../../../dom'
import type { NodeType } from '../model/level'
import type { Session, SessionState } from '../session'
import { SIGNS } from './signs'

/** Returns a function that opens the dialog while a type is to be chosen, and closes it else. */
export function createTypeChoice(
  dialog: HTMLDialogElement,
  session: Pick<Session, 'choose' | 'cancelChoice'>,
): (state: SessionState) => void {
  const menu = find(dialog, '.menu')
  const cancel = find<HTMLButtonElement>(dialog, '[data-cancel]')
  cancel.addEventListener('click', () => dialog.close())
  // Also closed by Escape and the back gesture of Android.
  dialog.addEventListener('close', session.cancelChoice)
  // The key that pressed "Upgrade" may still be held down. A repeated Enter would choose at once.
  dialog.addEventListener('keydown', (event) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault()
  })

  function buttonFor(type: NodeType): HTMLButtonElement[] {
    const { kind } = type
    if (kind === 'basic') return []
    const { name, description, path } = SIGNS[kind]
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.type = kind
    // The sign is only decoration, as the name says the same.
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>
      <span>${name}</span><small>${description}</small>`
    button.addEventListener('click', () => session.choose(type))
    return [button]
  }

  return ({ game, choosing }) => {
    if ((choosing !== undefined) === dialog.open) return
    if (choosing === undefined) {
      dialog.close()
      return
    }
    const choices = game.nodes[choosing]?.type.choices ?? []
    menu.replaceChildren(...choices.flatMap(buttonFor), cancel)
    dialog.showModal()
  }
}

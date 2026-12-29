import { registerSW } from 'virtual:pwa-register'

/** Registers the service worker and offers new versions to the user. */
export function setupPwa(): void {
  const updateSW = registerSW({
    onNeedRefresh: () => showUpdatePrompt(() => void updateSW()),
    onRegisterError: (error) => console.error('Service worker registration failed', error),
  })
}

function showUpdatePrompt(onUpdate: () => void): void {
  const container = document.querySelector<HTMLElement>('#update-prompt')
  const template = container?.querySelector('template')
  if (!container || !template) return

  const content = template.content.cloneNode(true) as DocumentFragment
  content.querySelector('[data-action="update"]')?.addEventListener('click', onUpdate)
  content
    .querySelector('[data-action="dismiss"]')
    ?.addEventListener('click', () => container.replaceChildren(template))
  container.replaceChildren(template, content)
}

// @vitest-environment happy-dom
import { registerSW } from 'virtual:pwa-register'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../index.html?raw'
import { setupPwa } from './pwa'

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn() }))

describe('update prompt', () => {
  const updateSW = vi.fn(async () => {})
  let reportNewVersion: () => void

  const prompt = () => document.querySelector('#update-prompt')
  const button = (action: string) =>
    prompt()?.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)

  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(registerSW).mockReturnValue(updateSW)
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    document.body.innerHTML = page.body.innerHTML

    setupPwa()
    const options = vi.mocked(registerSW).mock.lastCall?.[0]
    reportNewVersion = () => options?.onNeedRefresh?.()
  })

  it('shows nothing before a new version is reported', () => {
    expect(prompt()?.querySelector('p, button')).toBeNull()
  })

  it('hides on "Later" without updating and can be shown again', () => {
    reportNewVersion()
    expect(prompt()?.textContent).toContain('A new version is available.')

    button('dismiss')?.click()
    expect(prompt()?.querySelector('p, button')).toBeNull()
    expect(updateSW).not.toHaveBeenCalled()

    reportNewVersion()
    expect(button('dismiss')).toBeTruthy()
    expect(button('update')).toBeTruthy()
  })

  it('updates on "Update"', () => {
    reportNewVersion()
    button('update')?.click()
    expect(updateSW).toHaveBeenCalledOnce()
  })
})

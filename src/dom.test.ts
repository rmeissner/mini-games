// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createButton, onLongPress } from './dom'

describe('onLongPress', () => {
  const onHold = vi.fn()
  const onClick = vi.fn()
  let button: HTMLButtonElement

  function fire(type: string, options: PointerEventInit = {}): void {
    button.dispatchEvent(new PointerEvent(type, options))
  }

  /** The click that the browser sends after a tap or a press with the mouse. */
  function click(detail = 1): void {
    button.dispatchEvent(new MouseEvent('click', { detail }))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    onHold.mockReset()
    onClick.mockReset()
    button = createButton('')
    button.addEventListener('click', onClick)
    onLongPress(button, onHold)
  })
  afterEach(() => vi.useRealTimers())

  it('runs the action once while the button is held, and then ignores the click', () => {
    fire('pointerdown')
    vi.advanceTimersByTime(499)
    expect(onHold).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2000)
    fire('pointerup')
    click()

    expect(onHold).toHaveBeenCalledOnce()
    expect(onClick).not.toHaveBeenCalled()

    click()
    expect(onClick).toHaveBeenCalledOnce()
  })

  it.each(['pointerup', 'pointerleave', 'pointercancel'])('ends with %s', (type) => {
    fire('pointerdown')
    vi.advanceTimersByTime(300)
    fire(type)
    vi.advanceTimersByTime(1000)
    click()

    expect(onHold).not.toHaveBeenCalled()
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('does not start with the other buttons of a mouse', () => {
    fire('pointerdown', { button: 2 })
    vi.advanceTimersByTime(1000)

    expect(onHold).not.toHaveBeenCalled()
  })

  it('keeps the next tap or key if the click after the long press never came', () => {
    fire('pointerdown')
    vi.advanceTimersByTime(500)
    click(0)
    expect(onClick).toHaveBeenCalledOnce()

    fire('pointerdown')
    vi.advanceTimersByTime(500)
    fire('pointerdown')
    fire('pointerup')
    click()
    expect(onClick).toHaveBeenCalledTimes(2)
  })
})

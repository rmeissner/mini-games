import { describe, expect, it } from 'vitest'
import { createTimer } from './timer'

describe('timer', () => {
  it('counts only while running, from where it was', () => {
    let clock = 500
    const timer = createTimer(1000, () => clock)
    clock += 2000
    expect(timer.time()).toBe(1000)

    timer.setRunning(true)
    clock += 3000
    // Asking twice must not start the count anew.
    timer.setRunning(true)
    clock += 500
    expect(timer.time()).toBe(4500)

    timer.setRunning(false)
    timer.setRunning(false)
    clock += 60_000
    expect(timer.time()).toBe(4500)

    timer.setRunning(true)
    clock += 500
    expect(timer.time()).toBe(5000)
  })
})

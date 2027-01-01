import { expect, it, vi } from 'vitest'
import { createSession } from './session'

/** Your main node in Level 1. */
const YOUR_MAIN = 8

it('starts over with a new game', () => {
  const session = createSession()
  session.advance(3)
  expect(session.state.game.nodes[YOUR_MAIN]?.energy).toBeGreaterThan(15)

  session.start()
  expect(session.state.game.nodes[YOUR_MAIN]?.energy).toBe(15)
})

it('reports every change', () => {
  const onChange = vi.fn()
  const session = createSession({ onChange })
  session.start()
  session.advance(1)

  expect(onChange).toHaveBeenCalledTimes(2)
})

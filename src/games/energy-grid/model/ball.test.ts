import { describe, expect, it } from 'vitest'
import { AFTERMATH } from './aftermath'
import { Ball, type BallStart, moveBalls } from './ball'
import { SPECIAL } from './energy-kind'
import type { Player } from './map'

/** A ball on the path between the nodes 0 and 1, which starts at 0. */
function ball(player: Player, progress: number, changes: Partial<BallStart> = {}): Ball {
  return new Ball({ player, progress, energy: 1, from: 0, to: 1, ...changes })
}

/** A ball on the same path that starts at the other end. */
function oncoming(player: Player, progress: number, changes: Partial<BallStart> = {}): Ball {
  return ball(player, progress, { from: 1, to: 0, ...changes })
}

describe('balls', () => {
  it('move on with their speed', () => {
    expect(moveBalls([ball(0, 0.1)], 2).balls).toEqual([ball(0, 0.5)])
  })

  it('lose energy to poison until they are gone, also on their next path', () => {
    const infected = ball(0, 0.9, { poison: 0.4, onward: [2] })
    const next = infected.passOn()
    expect(next?.poison).toBe(0.4)

    expect(next && moveBalls([next], 2).balls[0]?.energy).toBeCloseTo(0.2)
    expect(next && moveBalls([next], 1).balls).toEqual([])
  })

  it('are infected with what they have when they use up poison, before they meet others', () => {
    const poison = oncoming(1, 0.5, { kind: SPECIAL.poison })
    const { balls } = moveBalls(
      [ball(0, 0.4, { energy: 101 }), poison, oncoming(1, 0.4, { energy: 80 })],
      1,
    )

    expect(balls).toMatchObject([{ player: 0, poison: 100 * AFTERMATH.ballPoison }])
  })

  it('report the place where they met, once', () => {
    // The second of player 1 finds the ball of player 0 used up.
    const balls = [ball(0, 0.2), oncoming(1, 0.4), oncoming(1, 0.4)]

    const first = moveBalls(balls, 1)

    expect(first.meetings).toEqual([{ from: 0, to: 1, progress: 0.4 }])
    expect(moveBalls(first.balls, 1).meetings).toEqual([])
  })

  it('are both gone when equal ones of different players meet', () => {
    expect(moveBalls([ball(0, 0.4), oncoming(1, 0.4)], 1).balls).toEqual([])
  })

  it('leave the stronger one with what is left', () => {
    const { balls } = moveBalls([ball(0, 0.4), oncoming(1, 0.4, { energy: 3 })], 1)

    expect(balls).toMatchObject([{ player: 1, energy: 2 }])
  })

  it('pass each other if they belong to the same player', () => {
    expect(moveBalls([ball(0, 0.4), oncoming(0, 0.4)], 1).balls).toHaveLength(2)
  })

  it('do not meet on different paths', () => {
    expect(moveBalls([ball(0, 0.4), oncoming(1, 0.4, { from: 2 })], 1).balls).toHaveLength(2)
  })

  it('pass on to the next path at its start, as they were', () => {
    // A bit beyond the end, as after a step that does not end just there.
    const arrived = ball(0, 1.004, { speed: 0.6, onward: [2, 3] })

    expect(arrived.passOn()).toEqual(ball(0, 0, { speed: 0.6, from: 1, to: 2, onward: [3] }))
    expect(ball(0, 1).passOn()).toBeNull()
  })

  it('meet when a faster one catches up', () => {
    expect(moveBalls([ball(0, 0.1, { speed: 0.6 }), ball(1, 0.3)], 1).balls).toEqual([])
  })

  // At this speed, the ball passes the whole path twice within the step.
  it.each([oncoming(1, 0), ball(1, 0.5)])('cannot slip through each other when fast', (other) => {
    expect(moveBalls([ball(0, 0, { speed: 120 }), other], 1 / 60).balls).toEqual([])
  })

  it('do not meet beyond the end of the path', () => {
    expect(moveBalls([ball(0, 0.5, { speed: 1 }), ball(1, 0.95)], 1).balls).toHaveLength(2)
  })

  it('meet when they reach each other just at the end of a step', () => {
    let balls = [ball(0, 0), oncoming(1, 0)]
    for (let step = 0; step < 150; step++) balls = moveBalls(balls, 1 / 60).balls

    expect(balls).toEqual([])
  })

  it('meet in the order in which they get to each other, not that of the list', () => {
    function threeBalls(): Ball[] {
      return [ball(0, 0.4, { energy: 2 }), oncoming(1, 0.5), oncoming(1, 0.4, { energy: 3 })]
    }
    const left = [{ player: 1, energy: 2, from: 1 }]

    expect(moveBalls(threeBalls(), 2).balls).toMatchObject(left)
    expect(moveBalls(threeBalls().toReversed(), 2).balls).toMatchObject(left)
  })
})

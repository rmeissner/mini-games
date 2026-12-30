// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { loadGame, saveBestTime } from './model/storage'
import { createSession, type Session } from './session'
import { PUZZLE } from './test-utils'

/** The time of the clock of the sessions, in milliseconds. */
let clock = 0

/** A new game with the first empty cell selected. Its number is 4. */
function playing(): Session {
  const session = createSession(() => clock)
  session.start(PUZZLE)
  session.select(2)
  return session
}

/** Fills the whole board, with a wrong number in the selected cell if asked for. */
function fill(session: Session, { mistake = false } = {}): void {
  PUZZLE.solution.forEach((digit, cell) => {
    if (PUZZLE.clues[cell] !== 0 || cell === 2) return
    session.select(cell)
    session.enter(digit)
  })
  session.select(2)
  session.enter(mistake ? 1 : 4)
}

describe('session', () => {
  beforeEach(() => localStorage.clear())

  it('does nothing without a game', () => {
    const session = createSession()

    session.select(2)
    expect(session.enter(4)).toBe('ignored')
    expect(session.erase()).toBe(false)
    expect(session.toggleNoting()).toBe(false)
    expect(session.undo()).toBe(false)
    expect(session.showHint()).toBeUndefined()
    expect(session.showMistakes()).toBe(false)
    expect(session.undoMistakes()).toBe(false)

    expect(session.state).toEqual({ noting: false, mistakesShown: false })
  })

  it('needs a selected cell to enter or erase', () => {
    const session = createSession()
    session.start(PUZZLE)

    expect(session.enter(4)).toBe('ignored')
    expect(session.erase()).toBe(false)
  })

  it('clears a number that is entered again', () => {
    const session = playing()

    expect(session.enter(4)).toBe('entered')
    expect(session.state.game?.values[2]).toBe(4)
    session.enter(4)
    expect(session.state.game?.values[2]).toBe(0)
  })

  it('notes numbers in notes mode', () => {
    const session = playing()

    session.toggleNoting()
    session.enter(4)

    expect(session.state.game?.values[2]).toBe(0)
    expect(session.state.game?.notes[2]).not.toBe(0)
  })

  it('starts a new game with no selection and no notes mode', () => {
    const session = playing()
    session.toggleNoting()

    session.start(PUZZLE)

    expect(session.state.selected).toBeUndefined()
    expect(session.state.noting).toBe(false)
  })

  it('reports the final check, and takes no numbers once solved', () => {
    const session = playing()

    fill(session)

    expect(session.state.game?.solved).toBe(true)
    expect(session.enter(1)).toBe('ignored')
    expect(session.toggleNoting()).toBe(false)
  })

  it('reports the final check of a board with a mistake only when it changes', () => {
    const session = playing()
    fill(session, { mistake: true })
    expect(session.markedCells()).toEqual([2])

    session.select(0)
    expect(session.enter(5)).toBe('entered')
    session.select(2)
    session.enter(1)
    expect(session.enter(1)).toBe('checked')
  })

  it('shows mistakes, which counts as help', () => {
    const session = playing()
    session.enter(1)
    expect(session.markedCells()).toEqual([])

    session.showMistakes()

    expect(session.markedCells()).toEqual([2])
    expect(session.state.game?.timed).toBe(false)
  })

  it.each<[string, (session: Session) => void]>([
    ['a number', (session) => session.enter(2)],
    ['erasing', (session) => session.erase()],
    ['undoing', (session) => session.undo()],
    ['undoing the mistakes', (session) => session.undoMistakes()],
    ['a new game', (session) => session.start(PUZZLE)],
  ])('stops showing mistakes after %s', (_, change) => {
    const session = playing()
    session.enter(1)
    session.showMistakes()

    change(session)

    expect(session.state.mistakesShown).toBe(false)
  })

  it('selects the cell of a hint, which counts as help', () => {
    const session = playing()

    const advice = session.showHint()

    expect(advice?.hint).toBeDefined()
    expect(session.state.selected).toBe(advice?.hint?.cell)
    expect(session.state.game?.timed).toBe(false)
  })

  it('offers to show mistakes, then to undo them, instead of a hint', () => {
    const session = playing()
    session.enter(1)

    expect(session.showHint()).toEqual({
      mistakes: 1,
      offerShowMistakes: true,
      offerUndoMistakes: false,
    })
    // Asking alone is no help yet.
    expect(session.state.game?.timed).toBe(true)

    session.showMistakes()
    expect(session.showHint()).toMatchObject({
      offerShowMistakes: false,
      offerUndoMistakes: true,
    })
  })

  it('runs the time only for an unsolved game in front of the player', () => {
    const session = playing()
    clock += 1000
    expect(session.time()).toBe(0)

    expect(session.setActive(true)).toBe(true)
    clock += 2000
    expect(session.setActive(false)).toBe(false)
    clock += 1000
    expect(session.time()).toBe(2000)

    session.setActive(true)
    clock += 3000
    fill(session)
    clock += 1000
    expect(session.time()).toBe(5000)
    expect(session.setActive(true)).toBe(false)
  })

  it('saves each change with the time played up to then', () => {
    const session = playing()
    expect(loadGame()?.time).toBe(0)
    session.setActive(true)

    const changes = [
      () => session.enter(1),
      () => session.showMistakes(),
      () => session.undoMistakes(),
      () => session.showHint(),
      () => session.erase(),
      () => session.undo(),
    ]
    for (const change of changes) {
      clock += 1000.5
      change()
      expect(loadGame()).toEqual(session.state.game)
      expect(loadGame()?.time).toBe(Math.floor(session.time()))
    }
  })

  it('saves the time on pausing, and now and then while it runs', () => {
    const session = playing()
    session.setActive(true)

    clock += 4999
    session.saveNowAndThen()
    expect(loadGame()?.time).toBe(0)
    clock += 1
    session.saveNowAndThen()
    expect(loadGame()?.time).toBe(5000)

    clock += 2000
    session.setActive(false)
    expect(loadGame()?.time).toBe(7000)
  })

  it('continues the saved game with its time, and starts a new one from zero', () => {
    const before = playing()
    before.setActive(true)
    clock += 3000
    before.setActive(false)

    const session = createSession(() => clock)
    expect(session.state.game).toEqual(before.state.game)
    expect(session.time()).toBe(3000)

    session.setActive(true)
    session.start(PUZZLE)
    clock += 1000
    expect(session.time()).toBe(1000)
  })

  it('records a best time on solving, and notes down the one before', () => {
    saveBestTime(PUZZLE.difficulty, 9000)
    const session = playing()
    session.setActive(true)
    clock += 4000

    fill(session)

    expect(session.state).toMatchObject({ newBest: true, previousBest: 9000 })
    expect(session.bestTimes()).toEqual({ [PUZZLE.difficulty]: 4000 })
    expect(loadGame()).toBeUndefined()

    session.start(PUZZLE)
    expect(session.state.newBest).toBeUndefined()
  })

  it('records no best time after help', () => {
    const session = playing()
    session.showHint()

    fill(session)

    expect(session.state.newBest).toBeUndefined()
    expect(session.bestTimes()).toEqual({})
  })
})

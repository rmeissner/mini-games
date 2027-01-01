// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { digitsOf } from './model/board'
import { loadGame, saveBestTime } from './model/storage'
import { createSession, type Session } from './session'
import { PUZZLE, TRIPLE_PUZZLE } from './test-utils'

/** The time of the clock of the sessions, in milliseconds. */
let clock = 0

/** A new game with the first empty cell selected. Its number is 4. */
function playing(): Session {
  const session = createSession({ now: () => clock })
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
    session.enter(4)
    session.erase()
    session.clear()
    session.toggleNoting()
    session.undo()
    session.check()
    session.showHint()
    session.showMistakes()
    session.undoMistakes()
    session.reopenResult()

    expect(session.state).toEqual({ noting: false, mistakesShown: false, running: false })
  })

  it('needs a selected cell to enter or erase', () => {
    const session = createSession()
    session.start(PUZZLE)

    session.enter(4)
    session.erase()

    expect(session.state.game?.history).toEqual([])
  })

  it('clears a number that is entered again', () => {
    const session = playing()

    session.enter(4)
    expect(session.state.game?.values[2]).toBe(4)
    session.enter(4)
    expect(session.state.game?.values[2]).toBe(0)
  })

  it('notes numbers in notes mode', () => {
    const session = playing()

    session.toggleNoting()
    session.enter(4)

    expect(session.state.game?.values[2]).toBe(0)
    // All numbers were noted before.
    expect(digitsOf(session.state.game?.notes[2] ?? 0)).toEqual([1, 2, 3, 5, 6, 7, 8, 9])
  })

  it('starts a new game with no selection and no notes mode', () => {
    const session = playing()
    session.toggleNoting()

    session.start(PUZZLE)

    expect(session.state.selected).toBeUndefined()
    expect(session.state.noting).toBe(false)
  })

  it('takes no numbers once solved', () => {
    const session = playing()
    fill(session)

    session.enter(1)
    session.toggleNoting()

    expect(session.state.game?.values[2]).toBe(4)
    expect(session.state.noting).toBe(false)
  })

  it('opens the result of the final check, and pauses the time while it is open', () => {
    const session = playing()
    session.setActive(true)
    clock += 2000

    fill(session, { mistake: true })

    expect(session.state.result).toMatchObject({ solved: false, mistakes: 1, time: 2000 })
    expect(session.state.running).toBe(false)
    clock += 1000
    session.closeResult()
    expect(session.state.result).toBeUndefined()
    clock += 3000
    expect(session.time()).toBe(5000)
  })

  it('opens a result again only when a number changes the full board', () => {
    const session = playing()
    fill(session, { mistake: true })
    session.closeResult()

    session.select(0)
    session.enter(5)
    expect(session.state.result).toBeUndefined()

    session.select(2)
    session.enter(1)
    session.enter(1)
    expect(session.state.result).toBeDefined()
  })

  it('reopens the result for a full board with mistakes, also after a restart', () => {
    fill(playing(), { mistake: true })

    const session = createSession()
    session.reopenResult()

    expect(session.state.result).toMatchObject({ mistakes: 1 })
    session.start(PUZZLE)
    expect(session.state.result).toBeUndefined()
  })

  it('does not reopen the result of a solved game', () => {
    const session = playing()
    fill(session)
    expect(session.state.result).toMatchObject({ solved: true })
    session.closeResult()

    session.reopenResult()

    expect(session.state.result).toBeUndefined()
  })

  it('keeps the hint open on selecting and noting, until it is closed', () => {
    const session = playing()
    session.showHint()

    session.select(0)
    session.toggleNoting()
    expect(session.state.hint).toBeDefined()

    session.closeHint()
    expect(session.state.hint).toBeUndefined()
  })

  it('reports each action once', () => {
    const onChange = vi.fn()
    const session = createSession({ onChange })
    session.start(PUZZLE)
    session.select(2)
    onChange.mockClear()

    // Filling in a number and showing mistakes take further steps of their own.
    session.enter(1)
    session.showHint()
    session.showMistakes()

    expect(onChange).toHaveBeenCalledTimes(3)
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
    ['removing the numbers', (session) => session.clear()],
    ['undoing', (session) => session.undo()],
    ['undoing the mistakes', (session) => session.undoMistakes()],
    ['a new game', (session) => session.start(PUZZLE)],
  ])('closes the hint and stops showing mistakes after %s', (_, change) => {
    const session = playing()
    session.enter(1)
    session.showMistakes()
    session.showHint()

    change(session)

    expect(session.state.mistakesShown).toBe(false)
    expect(session.state.hint).toBeUndefined()
  })

  it('selects the cell of a hint only at its last step', () => {
    const session = createSession()
    session.start(TRIPLE_PUZZLE)
    session.select(1)

    session.showHint()
    expect(session.state.hint?.step).toBe(0)
    expect(session.state.selected).toBe(1)

    session.showStep(1)
    expect(session.state.hint?.step).toBe(1)
    expect(session.state.selected).toBe(27)

    // There is no such step.
    session.showStep(2)
    expect(session.state.hint?.step).toBe(1)
  })

  it('selects the cell of a hint, which counts as help', () => {
    const session = playing()

    session.showHint()

    expect(session.state.hint?.next).toBeDefined()
    expect(session.state.selected).toBe(session.state.hint?.next?.cell)
    expect(session.state.game?.timed).toBe(false)
    expect(loadGame()).toEqual(session.state.game)
  })

  it('offers to show mistakes, then to undo them, instead of a hint', () => {
    const session = playing()
    session.enter(1)

    session.check()
    session.showHint()

    expect(session.state.hint).toEqual({
      isCheck: false,
      step: 0,
      mistakes: 1,
      offerShowMistakes: true,
      offerUndoMistakes: false,
    })
    // The check has told this already, so it is no help.
    expect(session.state.game?.timed).toBe(true)

    // The open hint follows.
    session.showMistakes()
    expect(session.state.hint).toMatchObject({
      offerShowMistakes: false,
      offerUndoMistakes: true,
    })
  })

  it('still counts for the best time after the free checks, whatever they find', () => {
    const session = playing()
    session.check()
    expect(session.state.hint).toMatchObject({ isCheck: true, mistakes: 0 })
    session.enter(1)
    session.check()
    expect(session.state.hint).toMatchObject({ isCheck: true, mistakes: 1 })
    session.enter(4)
    session.check()
    expect(session.state.game?.checksLeft).toBe(0)

    session.erase()
    session.check()
    expect(session.state.hint).toBeUndefined()

    fill(session)
    expect(session.state.newBest).toBe(true)
  })

  it('gives no help that the player does not agree to', () => {
    const confirmHelp = vi.fn(() => false)
    const session = createSession({ confirmHelp })
    session.start(PUZZLE)
    session.select(2)
    session.enter(1)

    // Not even that there is a mistake, as that is what a check is for.
    session.showHint()
    expect(session.state.hint).toBeUndefined()
    session.check()
    session.showMistakes()

    expect(session.markedCells()).toEqual([])
    expect(session.state.game?.timed).toBe(true)
    expect(confirmHelp).toHaveBeenCalledTimes(2)

    confirmHelp.mockReturnValue(true)
    session.showMistakes()
    session.undoMistakes()
    session.showHint()
    expect(session.state.hint?.next).toBeDefined()
    expect(confirmHelp).toHaveBeenCalledTimes(3)
  })

  it('runs the time only for an unsolved game in front of the player', () => {
    const session = playing()
    clock += 1000
    expect(session.time()).toBe(0)

    session.setActive(true)
    expect(session.state.running).toBe(true)
    clock += 2000
    session.setActive(false)
    expect(session.state.running).toBe(false)
    clock += 1000
    expect(session.time()).toBe(2000)

    session.setActive(true)
    clock += 3000
    fill(session)
    clock += 1000
    expect(session.time()).toBe(5000)
    session.setActive(true)
    expect(session.state.running).toBe(false)
  })

  it('saves each change with the time played up to then', () => {
    const session = playing()
    expect(loadGame()?.time).toBe(0)
    session.setActive(true)

    const changes = [
      () => session.enter(1),
      () => session.showMistakes(),
      () => session.undoMistakes(),
      () => session.check(),
      () => session.erase(),
      () => session.undo(),
      () => session.clear(),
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

    const session = createSession({ now: () => clock })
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

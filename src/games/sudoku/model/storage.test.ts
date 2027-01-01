// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PUZZLE } from '../test-utils'
import { createGame, type Game, setCell, toggleNote, undo } from './game'
import { loadBestTimes, loadGame, saveBestTime, saveGame } from './storage'

/** A game with notes and with one right and one wrong number, marked as by a check. */
function playedGame(): Game {
  const game = createGame(PUZZLE)
  toggleNote(game, 5, 2)
  toggleNote(game, 5, 8)
  setCell(game, 2, 4)
  setCell(game, 3, 9)
  return { ...game, wrong: [3], time: 65_000 }
}

/** The saved data of a played game, with some of it replaced. */
function savedWith(changes: object): string {
  return JSON.stringify({ version: 4, ...playedGame(), ...changes })
}

/** A board or other list of cells with one of them replaced. */
function changed(board: readonly unknown[], cell: number, digit: unknown): unknown[] {
  return board.map((other, index) => (index === cell ? digit : other))
}

describe('storage', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('restores a saved game, and nothing before one was saved', () => {
    expect(loadGame()).toBeUndefined()

    saveGame(playedGame())

    expect(loadGame()).toEqual(playedGame())
    expect(localStorage.length).toBe(1)
  })

  it('restores a game that can still be undone to the start', () => {
    saveGame(playedGame())
    const game = loadGame()
    if (!game) throw new Error('No saved game')

    while (game.history.length > 0) undo(game)

    // Undo does not turn back the time.
    expect(game).toEqual({ ...createGame(PUZZLE), time: 65_000 })
  })

  it('continues a game saved without notes, undo and time, which sets no best time', () => {
    const { notes, history, time, timed, checksLeft, checked, ...old } = playedGame()
    localStorage.setItem('sudoku-game', JSON.stringify({ version: 1, ...old }))

    const added = { notes: PUZZLE.clues.map(() => 0), history: [], time: 0, timed: false }
    expect(loadGame()).toEqual({ ...old, ...added, checksLeft: 3, checked: false })
  })

  it('continues a game saved without time, which sets no best time', () => {
    const { time, timed, checksLeft, checked, ...old } = playedGame()
    localStorage.setItem('sudoku-game', JSON.stringify({ version: 2, ...old }))

    expect(loadGame()).toEqual({ ...old, time: 0, timed: false, checksLeft: 3, checked: false })
  })

  it('continues a game saved without free checks, which then has all of them', () => {
    const { checksLeft, checked, ...old } = playedGame()
    localStorage.setItem('sudoku-game', JSON.stringify({ version: 3, ...old }))

    expect(loadGame()).toEqual({ ...old, checksLeft: 3, checked: false })
  })

  it('replaces a best time only with a faster one of the same difficulty', () => {
    expect(loadBestTimes()).toEqual({})

    expect(saveBestTime('easy', 250_900)).toBe(true)
    expect(saveBestTime('hard', 600_000)).toBe(true)
    // Both are shown as 4:10, so this is no better time.
    expect(saveBestTime('easy', 250_100)).toBe(false)
    expect(saveBestTime('easy', 300_000)).toBe(false)
    expect(loadBestTimes()).toEqual({ easy: 250_000, hard: 600_000 })

    expect(saveBestTime('easy', 249_999)).toBe(true)
    expect(loadBestTimes()).toEqual({ easy: 249_000, hard: 600_000 })
  })

  it.each([
    ['text that is not JSON', '{'],
    ['null', 'null'],
    ['another version', '{"version":2,"times":{"easy":1000}}'],
    ['no times', '{"version":1}'],
    ['broken entries', '{"version":1,"times":{"easy":-1,"medium":"9","toString":1}}'],
  ])('ignores best times with %s', (_, data) => {
    localStorage.setItem('sudoku-best-times', data)

    expect(loadBestTimes()).toEqual({})
  })

  it('removes the saved game once it is solved', () => {
    saveGame(playedGame())
    const game = createGame(PUZZLE)
    PUZZLE.solution.forEach((digit, cell) => {
      setCell(game, cell, digit)
    })

    saveGame(game)

    expect(localStorage.length).toBe(0)
  })

  it.each([
    ['text that is not JSON', '{'],
    ['no object', '42'],
    ['null', 'null'],
    ['another version', savedWith({ version: 0 })],
    ['an unknown difficulty', savedWith({ difficulty: 'toString' })],
    ['a missing board', savedWith({ values: undefined })],
    ['a short board', savedWith({ clues: PUZZLE.clues.slice(1) })],
    ['a number above 9', savedWith({ values: changed(PUZZLE.clues, 2, 10) })],
    ['a text as number', savedWith({ values: changed(PUZZLE.clues, 2, '4') })],
    ['an incomplete solution', savedWith({ solution: changed(PUZZLE.solution, 2, 0) })],
    ['a changed clue', savedWith({ values: changed(PUZZLE.clues, 0, 9) })],
    ['a clue against the solution', savedWith({ solution: changed(PUZZLE.solution, 0, 9) })],
    ['marks that are no list', savedWith({ wrong: 3 })],
    ['a mark on a right number', savedWith({ wrong: [0] })],
    ['a mark outside the board', savedWith({ wrong: [81] })],
    ['missing notes', savedWith({ notes: undefined })],
    ['too few notes', savedWith({ notes: [] })],
    ['notes that are no number', savedWith({ notes: changed(playedGame().notes, 5, '2') })],
    ['notes with more than 9 digits', savedWith({ notes: changed(playedGame().notes, 5, 512) })],
    ['notes on a clue', savedWith({ notes: changed(playedGame().notes, 0, 1) })],
    ['a missing history', savedWith({ history: undefined })],
    ['a missing time', savedWith({ time: undefined })],
    ['a negative time', savedWith({ time: -1 })],
    ['a missing time flag', savedWith({ timed: undefined })],
    ['too many free checks', savedWith({ checksLeft: 4 })],
    ['missing free checks', savedWith({ checksLeft: undefined })],
    ['a missing check flag', savedWith({ checked: undefined })],
    ['a change that is no list', savedWith({ history: [2] })],
    ['a short change', savedWith({ history: [[2, 0, 0]] })],
    ['a change on a clue', savedWith({ history: [[0, 0, 0, false]] })],
    ['a change outside the board', savedWith({ history: [[81, 0, 0, false]] })],
    ['a change with a number above 9', savedWith({ history: [[2, 10, 0, false]] })],
    ['a change with broken notes', savedWith({ history: [[2, 0, -1, false]] })],
    ['a change without a mark flag', savedWith({ history: [[2, 0, 0, 1]] })],
    ['a change that marks an empty cell', savedWith({ history: [[2, 0, 0, true]] })],
    ['a change that marks a right number', savedWith({ history: [[2, 4, 0, true]] })],
  ])('ignores %s', (_, data) => {
    localStorage.setItem('sudoku-game', data)

    expect(loadGame()).toBeUndefined()
  })

  it('does not throw when storage cannot be used', () => {
    function fail(): never {
      throw new Error('Storage is blocked or full')
    }
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail, removeItem: fail })

    expect(() => saveGame(playedGame())).not.toThrow()
    expect(() => saveGame({ ...playedGame(), solved: true })).not.toThrow()
    expect(loadGame()).toBeUndefined()
    expect(saveBestTime('easy', 1000)).toBe(false)
    expect(loadBestTimes()).toEqual({})
  })
})

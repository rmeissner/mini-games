// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { check, createGame, type Game, setCell } from './game'
import { loadGame, saveGame } from './storage'
import { PUZZLE } from './test-utils'

/** A game with one right and one wrong number, the wrong one marked as by a check. */
function playedGame(): Game {
  const game = createGame(PUZZLE)
  setCell(game, 2, 4)
  setCell(game, 3, 9)
  game.wrong = [3]
  return game
}

/** The saved data of a played game, with some of it replaced. */
function savedWith(changes: object): string {
  return JSON.stringify({ version: 1, ...playedGame(), ...changes })
}

/** A board of the puzzle with one cell replaced. */
function changed(board: readonly number[], cell: number, digit: unknown): unknown[] {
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

  it('removes the saved game once it is solved', () => {
    saveGame(playedGame())
    const game = createGame(PUZZLE)
    PUZZLE.solution.forEach((digit, cell) => {
      setCell(game, cell, digit)
    })
    check(game)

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
  })
})

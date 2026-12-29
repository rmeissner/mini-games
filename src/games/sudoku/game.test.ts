import { describe, expect, it } from 'vitest'
import { check, createGame, type Game, isFull, setCell } from './game'
import { PUZZLE } from './test-utils'

/** A game with the solution filled in, except for the given wrong entries. */
function filledGame(mistakes: Record<number, number> = {}): Game {
  const game = createGame(PUZZLE)
  PUZZLE.solution.forEach((digit, cell) => {
    setCell(game, cell, mistakes[cell] ?? digit)
  })
  return game
}

describe('game', () => {
  it('starts with the clues and survives JSON', () => {
    const game = createGame(PUZZLE)

    expect(game.values).toEqual(PUZZLE.clues)
    expect(JSON.parse(JSON.stringify(game))).toEqual(game)
  })

  it('enters, replaces and erases numbers', () => {
    const game = createGame(PUZZLE)

    setCell(game, 2, 7)
    expect(game.values[2]).toBe(7)
    setCell(game, 2, 4)
    expect(game.values[2]).toBe(4)
    setCell(game, 2, 0)
    expect(game.values[2]).toBe(0)
  })

  it('does not change clues', () => {
    const game = createGame(PUZZLE)

    setCell(game, 0, 9)
    setCell(game, 0, 0)

    expect(game.values[0]).toBe(5)
  })

  it('checks only a full board', () => {
    const game = createGame(PUZZLE)
    setCell(game, 2, 9)

    check(game)

    expect(isFull(game)).toBe(false)
    expect(game.wrong).toEqual([])
    expect(game.solved).toBe(false)
  })

  it('reports exactly the wrong cells until they are changed', () => {
    const game = filledGame({ 2: 9, 74: 1 })
    check(game)
    expect(game.wrong).toEqual([2, 74])
    expect(game.solved).toBe(false)

    setCell(game, 2, 9)
    expect(game.wrong).toEqual([2, 74])
    setCell(game, 2, 4)
    expect(game.wrong).toEqual([74])
  })

  it('accepts the solution and then stays unchanged', () => {
    const game = filledGame()

    check(game)
    setCell(game, 2, 0)

    expect(game.solved).toBe(true)
    expect(game.values).toEqual(PUZZLE.solution)
  })
})

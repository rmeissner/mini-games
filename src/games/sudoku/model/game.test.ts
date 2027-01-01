import { describe, expect, it } from 'vitest'
import { PUZZLE } from '../test-utils'
import { ALL_DIGITS, conflictsOf } from './board'
import {
  canCheck,
  clearNotes,
  clearNumbers,
  createGame,
  erase,
  type Game,
  hasNotes,
  hasNumbers,
  markHelped,
  setCell,
  toggleNote,
  undo,
  undoMistakes,
  useCheck,
} from './game'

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
    // All numbers are noted in the empty cells.
    expect(game.notes.slice(0, 4)).toEqual([0, 0, ALL_DIGITS, ALL_DIGITS])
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

  it('marks exactly the cells in conflict, including clues, until it is resolved', () => {
    const game = createGame(PUZZLE)
    expect(conflictsOf(game.values)).toEqual([])

    // The 5 of the first cell is in the same row and box as cell 2.
    setCell(game, 2, 5)
    expect(conflictsOf(game.values)).toEqual([0, 2])
    // The 6 in cell 54 is also in its column (cell 9) and its row (cell 55), both clues.
    setCell(game, 54, 6)
    expect(conflictsOf(game.values)).toEqual([0, 2, 9, 54, 55])

    setCell(game, 2, 4)
    expect(conflictsOf(game.values)).toEqual([9, 54, 55])
    undo(game)
    expect(conflictsOf(game.values)).toEqual([0, 2, 9, 54, 55])
    erase(game, 2)
    erase(game, 54)
    expect(conflictsOf(game.values)).toEqual([])
  })

  it('checks only once the board is full', () => {
    const game = createGame(PUZZLE)

    setCell(game, 2, 9)

    expect(game.wrong).toEqual([])
    expect(game.solved).toBe(false)
  })

  it('reports exactly the wrong cells when the last one is filled, and after corrections', () => {
    const game = filledGame({ 2: 9, 74: 1 })
    expect(game.wrong).toEqual([2, 74])
    expect(game.solved).toBe(false)

    setCell(game, 2, 9)
    expect(game.wrong).toEqual([2, 74])
    setCell(game, 2, 4)
    expect(game.wrong).toEqual([74])
    // A right number replaced by a wrong one is found as well.
    setCell(game, 3, 1)
    expect(game.wrong).toEqual([3, 74])
  })

  it('does not check after erasing or undoing', () => {
    const game = filledGame({ 2: 9 })

    erase(game, 3)
    expect(game.wrong).toEqual([2])
    undo(game)

    expect(game.wrong).toEqual([2])
  })

  it('accepts the solution and then stays unchanged', () => {
    const game = filledGame()

    setCell(game, 2, 0)

    expect(game.solved).toBe(true)
    expect(game.values).toEqual(PUZZLE.solution)
  })

  it('undoes mistakes back to the latest board without a wrong number', () => {
    const game = createGame(PUZZLE)
    setCell(game, 2, 4)
    toggleNote(game, 3, 6)
    const right = structuredClone(game)
    // All but the first entry, with mistakes in two of them.
    setCell(game, 3, 1)
    PUZZLE.solution.forEach((digit, cell) => {
      if (cell > 3) setCell(game, cell, cell === 74 ? 1 : digit)
    })
    expect(game.wrong).toEqual([3, 74])

    undoMistakes(game)

    expect(game).toEqual(right)
  })

  it('marks the mistakes that are older than the undo history', () => {
    // As restored from a save without history, followed by a change of one of the mistakes.
    const game: Game = { ...filledGame({ 2: 9, 74: 1 }), history: [] }
    setCell(game, 2, 8)
    erase(game, 3)

    undoMistakes(game)

    expect(game.history).toEqual([])
    expect([game.values[2], game.values[74]]).toEqual([9, 1])
    expect(game.wrong).toEqual([2, 74])
  })

  it('notes numbers on empty cells only, and keeps them under an entered number', () => {
    const game = createGame(PUZZLE)
    clearNotes(game)

    toggleNote(game, 0, 1)
    toggleNote(game, 2, 4)
    toggleNote(game, 2, 1)
    toggleNote(game, 3, 4)
    toggleNote(game, 2, 2)
    toggleNote(game, 2, 2)
    expect(game.notes.slice(0, 4)).toEqual([0, 0, 0b1001, 0b1000])

    setCell(game, 2, 4)
    toggleNote(game, 2, 9)
    expect(game.notes.slice(2, 4)).toEqual([0b1001, 0b1000])
    erase(game, 2)
    expect([game.values[2], game.notes[2]]).toEqual([0, 0b1001])
    erase(game, 2)
    expect(game.notes[2]).toBe(0)
  })

  it('undoes every kind of change, one by one back to the start', () => {
    const game = createGame(PUZZLE)
    const changes = [
      () => toggleNote(game, 2, 4),
      () => setCell(game, 2, 9),
      () => setCell(game, 2, 4),
      () => erase(game, 2),
      () => erase(game, 2),
      () => toggleNote(game, 3, 6),
      () => toggleNote(game, 3, 6),
    ]
    const states = changes.map((change) => {
      const before = structuredClone(game)
      change()
      return before
    })

    for (const before of states.reverse()) {
      undo(game)
      expect(game).toEqual(before)
    }
    undo(game)
    expect(game).toEqual(createGame(PUZZLE))
  })

  it('keeps no change for an action that changes nothing', () => {
    const game = createGame(PUZZLE)
    clearNotes(game)
    const { history } = game

    setCell(game, 0, 9)
    erase(game, 0)
    erase(game, 2)
    setCell(game, 2, 0)
    toggleNote(game, 0, 1)

    expect(game.history).toBe(history)
  })

  it('brings back the mark of a failed check along with the wrong number', () => {
    const game = filledGame({ 2: 9 })
    setCell(game, 2, 0)

    undo(game)
    expect([game.values[2], game.wrong]).toEqual([9, [2]])
    // Taking back the entry of the wrong number removes its mark with it.
    while (game.values[2] !== 0) undo(game)
    expect(game.wrong).toEqual([])
  })

  it('has three free checks, and none to use while the numbers stay the same', () => {
    const game = createGame(PUZZLE)
    useCheck(game)
    expect(canCheck(game)).toBe(false)
    toggleNote(game, 5, 2)
    undo(game)
    useCheck(game)
    expect(game.checksLeft).toBe(2)

    setCell(game, 2, 1)
    useCheck(game)
    undo(game)
    useCheck(game)
    expect(game.checksLeft).toBe(0)
    setCell(game, 2, 1)
    expect(canCheck(game)).toBe(false)
  })

  it('needs no free check right after the final check', () => {
    const game = createGame(PUZZLE)
    PUZZLE.solution.forEach((digit, cell) => {
      setCell(game, cell, cell === 2 ? 1 : digit)
    })
    expect(canCheck(game)).toBe(false)
    erase(game, 2)
    expect(canCheck(game)).toBe(true)
  })

  it('removes all numbers but the clues, and shows the notes again', () => {
    const game = createGame(PUZZLE)
    expect(hasNumbers(game)).toBe(false)
    toggleNote(game, 2, 9)
    const before = structuredClone(game)
    setCell(game, 2, 9)
    setCell(game, 3, 6)
    useCheck(game)

    clearNumbers(game)

    expect([game.values, game.notes]).toEqual([before.values, before.notes])
    expect(hasNumbers(game)).toBe(false)
    expect(canCheck(game)).toBe(true)
  })

  it('removes all notes, and keeps the numbers with their marks', () => {
    const game = filledGame({ 2: 9 })
    erase(game, 3)
    const { values, wrong } = game

    clearNotes(game)

    expect(hasNotes(game)).toBe(false)
    expect([game.values, game.wrong]).toEqual([values, wrong])
    // The mistake can still be undone.
    undoMistakes(game)
    expect(game.values[2]).toBe(0)
    expect(game.wrong).toEqual([])
  })

  it('takes back a removal one cell at a time', () => {
    const game = createGame(PUZZLE)
    const { notes } = game
    clearNotes(game)
    while (game.history.length > 0) undo(game)
    expect(game.notes).toEqual(notes)
  })

  it('removes nothing from a solved game', () => {
    const game = filledGame()
    expect([hasNumbers(game), hasNotes(game)]).toEqual([false, false])
    clearNumbers(game)
    expect(game.values).toEqual(PUZZLE.solution)
  })

  it('brings back no free check by removing only notes', () => {
    const game = createGame(PUZZLE)
    useCheck(game)

    clearNotes(game)

    expect(canCheck(game)).toBe(false)
  })

  it('can set no best time once helped, not even after undoing', () => {
    const game = createGame(PUZZLE)
    expect(game.timed).toBe(true)

    setCell(game, 2, 4)
    markHelped(game)
    undo(game)

    expect(game.timed).toBe(false)
  })

  it('cannot undo a solved game', () => {
    const game = filledGame()

    undo(game)

    expect(game.values).toEqual(PUZZLE.solution)
  })
})

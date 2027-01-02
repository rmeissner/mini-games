import { describe, expect, it } from 'vitest'
import { BALL_SPEED } from './ball'
import { Game } from './game'
import {
  COMPUTER,
  type MapNode,
  type NodeType,
  type Path,
  type Player,
  SECOND_COMPUTER,
  YOU,
} from './map'
import { EnergyNode } from './node'

const TYPE: NodeType = {
  capacity: 10,
  production: 0,
  sending: 2,
  kept: 0.5,
  maxLevel: 5,
  boost: 1,
  armor: 0,
  upgradeCost: 0.5,
  kind: 'basic',
  ballSpeed: 1,
  dischargeSpeed: 1,
  shield: false,
  shieldBonus: 0,
  link: false,
  linkBoost: 1,
  choices: [],
}

function node(owner: Player | null, energy: number, main = false): MapNode {
  return { column: 0, row: 0, main, type: TYPE, owner, energy }
}

/** A node of the computer without a part in the fights, and a neutral one next to it. */
const TOWER = 3
const NEUTRAL = 4
/** Nodes with enough energy to beat a main node: two of yours, and one of the computer. */
const [FIRST, SECOND, THIRD] = [5, 6, 7]

/** The nodes 0 to 2 are the main nodes, each with the number of its player. Nothing produces. */
function game(): Game {
  const nodes = [
    node(YOU, 5, true),
    node(COMPUTER, 5, true),
    node(SECOND_COMPUTER, 5, true),
    node(COMPUTER, 10),
    node(null, 0),
    node(YOU, 8),
    node(YOU, 8),
    node(COMPUTER, 8),
  ]
  const paths: Path[] = [
    [TOWER, NEUTRAL],
    [FIRST, COMPUTER],
    [SECOND, SECOND_COMPUTER],
    [THIRD, YOU],
  ]
  return new Game({ nodes, paths })
}

/** Your first node beats the computer. */
function beatComputer(board: Game): void {
  board.discharge(YOU, FIRST, [COMPUTER])
  while (board.nodes[COMPUTER]?.owner === COMPUTER) board.advance(0.1)
}

describe('a game of three players', () => {
  it('goes on when one computer is out, and is won once both are', () => {
    const board = game()
    beatComputer(board)
    expect(board.winner).toBeNull()

    board.discharge(YOU, SECOND, [SECOND_COMPUTER])
    board.advance(5)
    expect(board.winner).toBe(YOU)
  })

  it('is over as soon as you are out, and you have not won', () => {
    const board = game()
    board.discharge(COMPUTER, THIRD, [YOU])
    board.advance(5)

    expect(board.winner).not.toBeNull()
    expect(board.winner).not.toBe(YOU)
  })

  it('makes the nodes of a computer that is out neutral, with their energy', () => {
    const board = game()
    board.upgrade(COMPUTER, TOWER)
    board.setRoute(COMPUTER, TOWER, [NEUTRAL])
    beatComputer(board)
    board.advance(5)

    const neutral = { owner: null, charger: null, level: 1, route: [] }
    expect(board.nodes[THIRD]).toMatchObject({ ...neutral, energy: 8 })
    expect(board.nodes[TOWER]).toMatchObject(neutral)
  })

  it('keeps the energy in a neutral node, which is then nobody’s', () => {
    const board = game()
    board.setRoute(COMPUTER, TOWER, [NEUTRAL])
    board.advance(1 / BALL_SPEED + 0.5)
    const charged = board.nodes[NEUTRAL]?.energy
    expect(charged).toBeGreaterThan(0)
    board.setRoute(COMPUTER, TOWER, [])
    board.advance(1 / BALL_SPEED)
    const before = board.nodes[NEUTRAL]?.energy

    beatComputer(board)
    expect(board.nodes[NEUTRAL]).toMatchObject({ owner: null, charger: null, energy: before })
  })

  it('drops energy that does not fit anymore at level 1', () => {
    const tower = new EnergyNode(node(COMPUTER, 10), 0)
    tower.upgrade()
    tower.receive(COMPUTER, 15)
    expect(tower.energy).toBe(20)

    tower.release(COMPUTER)
    expect(tower).toMatchObject({ owner: null, energy: 10 })
  })

  it('removes the balls of a computer that is out', () => {
    const board = game()
    board.setRoute(COMPUTER, TOWER, [NEUTRAL])
    board.discharge(YOU, FIRST, [COMPUTER])
    board.advance(1)
    expect(board.balls.some(({ player }) => player === COMPUTER)).toBe(true)

    while (board.nodes[COMPUTER]?.owner === COMPUTER) board.advance(0.1)
    expect(board.balls).toEqual([])
  })
})

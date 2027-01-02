import { beforeEach, describe, expect, it } from 'vitest'
import { Game } from './game'
import { COMPUTER, type MapNode, type NodeType, type Player, SECOND_COMPUTER, YOU } from './map'
import type { EnergyNode } from './node'

// Upgrades are free, so that a main node gets to level 5 at once.
const TYPE: NodeType = {
  capacity: 10,
  production: 0,
  sending: 2,
  kept: 0.5,
  maxLevel: 5,
  boost: 0,
  armor: 0,
  upgradeCost: 0,
  kind: 'basic',
  ballSpeed: 1,
  dischargeSpeed: 1,
  shield: false,
  shieldBonus: 0,
  link: false,
  linkBoost: 1,
  choices: [],
}

// Each node has a path to the next one.
const YOUR_MAIN = 0
const YOURS = 1
const FREE = 2
const THEIRS = 3
const THEIR_MAIN = 4
const THIRD_MAIN = 5

function node(owner: Player | null, changes: Partial<MapNode> = {}): MapNode {
  return { column: 0, row: 0, main: false, type: TYPE, owner, energy: 5, ...changes }
}

function level(game: Game, main: number, until: number): void {
  const owner = game.nodes[main]?.owner ?? YOU
  while ((game.nodes[main]?.level ?? until) < until) game.upgrade(owner, main)
}

describe('shield', () => {
  let game: Game

  beforeEach(() => {
    const nodes = [
      node(YOU, { main: true }),
      node(YOU),
      node(null, { energy: 0 }),
      node(COMPUTER),
      node(COMPUTER, { main: true }),
      node(SECOND_COMPUTER, { main: true }),
    ]
    const paths = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ] as const
    game = new Game({ nodes, paths })
    for (const main of [YOUR_MAIN, THEIR_MAIN]) level(game, main, 5)
  })

  it('needs a main node at level 5', () => {
    expect(game.shields[2]).toMatchObject({ player: SECOND_COMPUTER, isUnlocked: false })
    level(game, THIRD_MAIN, 4)
    expect(game.canShield(SECOND_COMPUTER, THIRD_MAIN)).toBe(false)
    level(game, THIRD_MAIN, 5)
    expect(game.canShield(SECOND_COMPUTER, THIRD_MAIN)).toBe(true)
  })

  it.each([
    ['your main node', YOUR_MAIN, true],
    ['another node of yours', YOURS, true],
    ['a neutral node next to one of yours', FREE, true],
    ['a node that is further away', THEIRS, false],
  ])('knows whether it can be cast on %s', (_, target, isAllowed) => {
    game.castShield(YOU, target)

    expect(game.shields[0]?.node).toBe(isAllowed ? target : null)
  })

  it('can be cast on a node of another player next to yours', () => {
    game.castShield(COMPUTER, THIRD_MAIN)

    expect(game.shields[1]?.node).toBe(THIRD_MAIN)
  })

  it('is not cast on a node that has one already', () => {
    game.castShield(YOU, FREE)
    game.castShield(COMPUTER, FREE)

    expect(game.shields[1]).toMatchObject({ node: null, isReady: true })
  })

  it('lasts 5 seconds, and can be cast again after a minute', () => {
    game.castShield(YOU, YOURS)
    expect(game.shields[0]).toMatchObject({ left: 5, wait: 60, isReady: false })

    game.advance(4.9)
    expect(game.shields[0]?.node).toBe(YOURS)
    game.castShield(YOU, YOUR_MAIN)
    expect(game.shields[0]?.node).toBe(YOURS)
    game.advance(0.1)
    expect(game.shields[0]).toMatchObject({ node: null, left: 0, isReady: false })

    game.advance(54.9)
    expect(game.canShield(YOU, YOURS)).toBe(false)
    game.advance(0.1)
    expect(game.shields[0]).toMatchObject({ wait: 0, isReady: true })
  })

  it('stops the energy of others, also a discharge', () => {
    game.discharge(COMPUTER, THEIRS, [FREE])
    game.advance(1)
    game.castShield(YOU, FREE)
    game.advance(4)

    expect(game.nodes[FREE]).toMatchObject({ charger: null, energy: 0 })
    expect(game.balls).toEqual([])
  })

  it('no longer stops energy once it is over', () => {
    game.castShield(YOU, FREE)
    game.advance(1)
    game.discharge(COMPUTER, THEIRS, [FREE])
    game.advance(5)

    expect(game.nodes[FREE]).toMatchObject({ charger: COMPUTER, energy: 5 })
  })

  it('lets your energy in', () => {
    game.discharge(YOU, YOURS, [FREE])
    game.advance(1)
    game.castShield(YOU, FREE)
    game.advance(4)

    expect(game.nodes[FREE]).toMatchObject({ charger: YOU, energy: 5 })
  })

  it('cuts off a node of another player, which can still send', () => {
    level(game, THIRD_MAIN, 5)
    game.discharge(COMPUTER, THEIRS, [THEIR_MAIN])
    game.discharge(COMPUTER, THEIR_MAIN, [THEIRS])
    game.advance(1)
    game.castShield(SECOND_COMPUTER, THEIR_MAIN)
    game.advance(4)

    expect(game.nodes[THEIR_MAIN]?.energy).toBe(0)
    expect(game.nodes[THEIRS]?.energy).toBe(5)
  })

  it('stops balls of others that only want to pass', () => {
    // So that the node of the computer is next to one of yours.
    ;(game.nodes[FREE] as EnergyNode).receive(YOU, 10)
    game.discharge(COMPUTER, THEIR_MAIN, [THEIRS, FREE])
    game.advance(1)
    game.castShield(YOU, THEIRS)
    game.advance(4)

    expect(game.balls).toEqual([])
    expect(game.nodes[THEIRS]).toMatchObject({ owner: COMPUTER, energy: 5 })
  })

  it('stays when the node changes its owner', () => {
    game.castShield(YOU, FREE)
    ;(game.nodes[FREE] as EnergyNode).receive(YOU, 10)
    game.advance(1)

    expect(game.nodes[FREE]?.owner).toBe(YOU)
    expect(game.shields[0]?.node).toBe(FREE)
  })

  it('ends when its player is out', () => {
    game.castShield(COMPUTER, THEIRS)
    ;(game.nodes[THEIR_MAIN] as EnergyNode).receive(SECOND_COMPUTER, 100)
    game.advance(1)

    expect(game.shields.map(({ player }) => player)).toEqual([YOU, SECOND_COMPUTER])
  })

  it('is not cast after the end', () => {
    ;(game.nodes[YOUR_MAIN] as EnergyNode).receive(COMPUTER, 100)
    game.advance(1)
    game.castShield(COMPUTER, THEIRS)

    expect(game.winner).toBe(COMPUTER)
    expect(game.shields.every(({ node }) => node === null)).toBe(true)
  })
})

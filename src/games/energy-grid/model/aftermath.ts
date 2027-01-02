// What special energy does to the ball or node that used it up.

import type { Ball } from './ball'
import type { EnergyKind } from './energy-kind'
import type { EnergyNode } from './node'

/** All values to balance it with. */
export const AFTERMATH = {
  /** What an infected ball loses per second, as a share of the energy that it had then. */
  ballPoison: 0.1,
  /** What an infected node loses per second, as a share of its capacity, and for how long. */
  nodePoison: 0.04,
  poisonLasts: 5,
  jamLasts: 4,
}

/** A ball used up energy of this kind. */
export function affectBall(ball: Ball, { aftermath }: EnergyKind): void {
  if (aftermath === 'poison') ball.infect(AFTERMATH.ballPoison)
}

/** A node used up energy of this kind, and did not get lost. */
export function affectNode(node: EnergyNode, { aftermath }: EnergyKind): void {
  if (aftermath === 'poison') node.infect(AFTERMATH.nodePoison, AFTERMATH.poisonLasts)
  if (aftermath === 'rust') node.loseLevel()
  if (aftermath === 'jam') node.jam(AFTERMATH.jamLasts)
}

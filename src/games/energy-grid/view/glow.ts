// The soft glow around balls and main nodes. A shadow is slow to draw, so each glow is drawn only
// once to an image of its own, which is then copied to the board.

import type { Point } from './layout'

/** Draws the glow of a disc with this radius, which reaches about `blur` further. */
export type DrawGlow = (
  context: CanvasRenderingContext2D,
  color: string,
  center: Point,
  radius: number,
  blur: number,
) => void

export function createGlow(): DrawGlow {
  // By color and size, which change with the screen.
  const images = new Map<string, HTMLCanvasElement>()
  return (context, color, { x, y }, radius, blur) => {
    const ratio = window.devicePixelRatio
    const key = `${color} ${radius} ${blur} ${ratio}`
    let image = images.get(key)
    if (!image) {
      image = paintGlow(color, radius * ratio, blur * ratio)
      images.set(key, image)
    }
    const size = image.width / ratio
    // On whole pixels of the screen, which is several times faster to copy.
    const left = Math.round((x - size / 2) * ratio) / ratio
    const top = Math.round((y - size / 2) * ratio) / ratio
    context.drawImage(image, left, top, size, size)
  }
}

/** A disc with its shadow, in pixels of the screen. */
function paintGlow(color: string, radius: number, blur: number): HTMLCanvasElement {
  const image = document.createElement('canvas')
  image.width = image.height = Math.ceil(2 * (radius + blur))
  const context = image.getContext('2d')
  if (!context) return image
  context.fillStyle = color
  context.shadowColor = color
  context.shadowBlur = blur
  context.arc(image.width / 2, image.width / 2, radius, 0, 2 * Math.PI)
  context.fill()
  return image
}

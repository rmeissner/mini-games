// How an amount of energy is shown.

/** In whole numbers, and large ones shortened to at most three digits, e.g. 12.3k. */
export function formatAmount(energy: number): string {
  const whole = Math.floor(energy)
  if (whole < 1000) return String(whole)
  const thousands = whole / 1000
  return thousands < 1000 ? `${shorten(thousands)}k` : `${shorten(thousands / 1000)}M`
}

/** Cut off and not rounded, so that it is never shown as more than it is. */
function shorten(value: number): string {
  return String(value < 100 ? Math.floor(value * 10) / 10 : Math.floor(value))
}

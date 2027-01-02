/** The time as m:ss, or h:mm:ss from an hour on. Started seconds are not counted. */
export function formatTime(milliseconds: number): string {
  const total = Math.floor(milliseconds / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const seconds = String(total % 60).padStart(2, '0')
  if (hours === 0) return `${minutes}:${seconds}`
  return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
}

const AGE_FORMAT = new Intl.RelativeTimeFormat('en')

/** How long ago something was, in the largest unit that fits, e.g. "2 hours ago". */
export function formatAge(milliseconds: number): string {
  const minutes = Math.floor(milliseconds / 60_000)
  // Also if the clock of the device is behind.
  if (minutes < 1) return 'just now'
  if (minutes < 60) return AGE_FORMAT.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return AGE_FORMAT.format(-hours, 'hour')
  return AGE_FORMAT.format(-Math.floor(hours / 24), 'day')
}

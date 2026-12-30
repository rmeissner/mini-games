// Runs the generator off the main thread, so that the page stays responsive during slow levels.
// It is sent a difficulty and answers with a puzzle of that level.

import { generate } from './generator'
import type { Difficulty } from './puzzle'

addEventListener('message', (event: MessageEvent<Difficulty>) => {
  postMessage(generate(event.data))
})

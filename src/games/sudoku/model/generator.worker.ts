// Runs the generator off the main thread, so that the page stays responsive during slow levels.
// It is sent a difficulty and answers with a puzzle of that level.

import { type Difficulty, generate } from './generator'

addEventListener('message', (event: MessageEvent<Difficulty>) => {
  postMessage(generate(event.data))
})

// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import indexHtml from '../../../../index.html?raw'
import { find } from '../../../dom'
import { STRATEGIES } from '../model/difficulty'
import { saveDifficulty } from '../model/storage'
import { createDifficultyChoice } from './difficulty-choice'

/** The choice as index.html has it. */
function choices(): HTMLElement {
  const page = new DOMParser().parseFromString(indexHtml, 'text/html')
  return find(page, '[data-difficulties]')
}

describe('difficulty choice', () => {
  beforeEach(() => localStorage.clear())

  it('offers all difficulties', () => {
    const values = [...choices().querySelectorAll('input')].map(({ value }) => value)

    expect(values).toEqual(Object.keys(STRATEGIES))
  })

  it('starts with the one of last time', () => {
    saveDifficulty('hard')
    const fieldset = choices()

    expect(createDifficultyChoice(fieldset).difficulty).toBe('hard')
    expect(find<HTMLInputElement>(fieldset, ':checked').value).toBe('hard')
  })
})

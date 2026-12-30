import { describe, expect, it } from 'vitest'
import indexHtml from '../index.html?raw'

/** The content of every style of the app by its path, including those added later. */
const styles = import.meta.glob<string>('./**/*.css', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Hex colors, color functions and common color names, as a whole word: "red", but not "--red". */
const COLORS = [
  /#[0-9a-f]{3,8}\b/i,
  /(?<![\w-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i,
  /(?<![\w-])(black|white|gr[ae]y|silver|red|orange|gold|yellow|green|blue|purple|pink|brown)(?![\w-])/i,
]

/**
 * The values of all declarations. Selectors and property names are left out, as they can look like
 * colors, e.g. white-space. So are comments and quoted text.
 */
function valuesOf(css: string): string[] {
  const code = css.replace(/\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'/g, '')
  // From a colon to the end of the declaration: " 0 auto" in "margin: 0 auto;".
  return [...code.matchAll(/:([^:;{}]+)(?=[;}])/g)].map(([, value = '']) => value.trim())
}

function isTheme(path: string): boolean {
  return path.endsWith('/theme.css')
}

describe('theme', () => {
  it('keeps colors out of all styles but the themes', () => {
    // Without the content of the files, this test would pass without checking anything.
    expect(styles['./style.css']).toContain('body {')

    const colors = Object.entries(styles)
      .filter(([path]) => !isTheme(path))
      .flatMap(([path, css]) =>
        valuesOf(css)
          .filter((value) => COLORS.some((color) => color.test(value)))
          .map((value) => `${path}: ${value}`),
      )
    expect(colors).toEqual([])
  })

  it('defines every variable that is used', () => {
    const all = Object.values(styles).join('\n')
    const used = [...all.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name)
    const defined = [...all.matchAll(/(--[\w-]+):/g)].map(([, name]) => name)

    expect(used).not.toEqual([])
    expect(used.filter((name) => !defined.includes(name))).toEqual([])
  })

  it('has the background color as the theme color of the page', () => {
    const background = styles['./theme.css']?.match(/--color-background:\s*([^;]+);/)?.[1]
    const themeColor = indexHtml.match(/name="theme-color" content="([^"]+)"/)?.[1]

    expect(background).toBeDefined()
    expect(themeColor).toBe(background)
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** Prüft die Farb-Tokens direkt an der Quelle gegen WCAG AA. */
const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
const block = (marker: string) => {
  const from = css.indexOf(marker)
  return Object.fromEntries([...css.slice(from, css.indexOf('}', from)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
}
const shared = block(':root {')
const themes = { dunkel: block(":root[data-theme='dark'] {"), hell: block(":root[data-theme='light'] {") }

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each(Object.entries(themes))('Kontrast, Farbschema %s', (_, t) => {
  it.each([
    ['text', 'bg'], ['text', 'surface'], ['text', 'raised'], ['text', 'hover'], ['muted', 'bg'], ['muted', 'surface'], ['muted', 'raised'],
    ['on-accent', 'accent'], ['on-accent', 'accent-hover'], ['danger', 'bg'], ['danger', 'surface'], ['danger', 'raised'],
  ])('Text %s auf %s mindestens 4,5:1', (a, b) => expect(contrast(t[a], t[b])).toBeGreaterThanOrEqual(4.5))
  it.each([['edge', 'bg'], ['edge', 'surface'], ['accent', 'bg'], ['accent', 'surface'], ['accent', 'raised']])(
    'Rahmen und Fokusring %s auf %s mindestens 3:1', (a, b) => expect(contrast(t[a], t[b])).toBeGreaterThanOrEqual(3))
})

it('Zeichen auf den Zugsymbolen mindestens 3:1', () => {
  const dark = new Set(['c-inaccuracy', 'c-mistake', 'c-miss'])
  for (const [name, color] of Object.entries(shared).filter(([n]) => n.startsWith('c-') && !n.startsWith('c-ink')))
    expect(contrast(color, dark.has(name) ? shared['c-ink-dark'] : shared['c-ink-light']), name).toBeGreaterThanOrEqual(3)
})

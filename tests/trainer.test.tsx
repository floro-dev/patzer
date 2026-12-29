import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { MoveClass } from '../src/chess/types'
import { CLASS_LABEL } from '../src/coach/coach'
import { Figure, type Face } from '../src/trainer/Figure'
import { ANIMALS, PERSONAS, reaction } from '../src/trainer/personas'

const MOODS = Object.keys(CLASS_LABEL) as MoveClass[]
const draw = (animal: (typeof ANIMALS)[number], mood: Face) => renderToStaticMarkup(createElement(Figure, { animal, mood, name: PERSONAS[animal].name }))

describe('Trainer', () => {
  it.each(ANIMALS)('%s reagiert auf jede Zugkategorie mit Bild und Spruch', (animal) => {
    const drawings = MOODS.map((m) => draw(animal, m))
    expect(new Set(drawings).size).toBe(10)
    for (const svg of drawings) expect(svg).not.toMatch(/NaN|undefined/)
    for (const m of MOODS) {
      expect(PERSONAS[animal].says[m].length).toBeGreaterThan(4)
      expect(PERSONAS[animal].saysRival[m]).not.toBe(PERSONAS[animal].says[m])
    }
  })
  it('hält zu dir: freut sich über Fehler des Gegners und jubelt nicht über seine guten Züge', () => {
    const happy: MoveClass[] = ['brilliant', 'great', 'best', 'excellent']
    for (const m of ['inaccuracy', 'mistake', 'miss', 'blunder'] as const) expect(happy).toContain(reaction(m, true))
    for (const m of ['brilliant', 'great', 'best', 'excellent', 'good'] as const) expect(happy).not.toContain(reaction(m, true))
    for (const m of MOODS) expect(reaction(m, false)).toBe(m)
  })
  it('feiert dein Matt und tröstet, wenn du matt bist', () => {
    expect(reaction('mate', false)).toBe('mate')
    expect(reaction('mate', true)).toBe('mated')
    for (const a of ANIMALS) {
      const both = [draw(a, 'mate'), draw(a, 'mated')]
      expect(both[0]).toMatch(/c-crown/)
      expect(both[1]).toMatch(/c-cloud/)
      for (const svg of both) expect(svg).not.toMatch(/NaN|undefined/)
      expect(PERSONAS[a].says.mate).not.toBe(PERSONAS[a].saysRival.mate)
    }
    expect(draw('nico', 'mate')).not.toMatch(/c-cheer-r/)
  })
  it('verspricht bei Fehlern des Gegners nichts zum Schlagen, denn oft gibt es nichts', () => {
    for (const a of ANIMALS)
      for (const m of ['inaccuracy', 'mistake', 'miss', 'blunder'] as const) expect(PERSONAS[a].saysRival[m]).not.toMatch(/schnapp|fass|beute|zuschlag|hol |nimm|lücke/i)
  })
  it('Nico hat nur sein rechtes Vorderbein (vom Betrachter aus links)', () => {
    for (const mood of ['brilliant', 'book', 'blunder'] as const) {
      expect(draw('nico', mood)).toMatch(/c-(cheer|hold|cover)-l/)
      expect(draw('nico', mood)).not.toMatch(/c-(cheer|hold|cover)-r/)
      expect(draw('lola', mood)).toMatch(/c-(cheer|hold|cover)-r/)
    }
  })
})

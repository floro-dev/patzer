import { positionKey } from './positionKey'

export interface OpeningInfo {
  eco: string
  family: string
  variation: string
  /** So viele Halbzüge ab Partiebeginn stehen im Buch */
  bookPlies: number
  /** Eröffnungsname nach jedem Halbzug (Index = Stellung), soweit die Stellung einen eigenen Namen hat */
  trail: (string | undefined)[]
}

export const openingName = (o: { family: string; variation: string }) => [o.family, o.variation].filter(Boolean).join(', ')

type Book = { names: [string, string, string][]; index: Map<string, number> }
let book: Promise<Book> | undefined

/** Lädt das Buch erst, wenn es gebraucht wird (eigener Chunk, offline im Cache). */
export function loadBook(): Promise<Book> {
  book ??= import('../data/openings.json').then(({ default: raw }) => {
    const index = new Map<string, number>()
    for (const entry of raw.keys.split(' ')) {
      const [key, name] = entry.split(':')
      index.set(key, name === undefined ? -1 : parseInt(name, 36))
    }
    return { names: raw.names as [string, string, string][], index }
  })
  return book
}

/** Sucht die letzte benannte Stellung der Partie. `fens[0]` ist die Startstellung. */
export async function findOpening(fens: string[]): Promise<OpeningInfo> {
  const { names, index } = await loadBook()
  const info: OpeningInfo = { eco: '', family: '', variation: '', bookPlies: 0, trail: [] }
  let inBook = true
  for (let i = 1; i < fens.length && i <= 40; i++) {
    const hit = index.get(positionKey(fens[i]))
    if (hit === undefined) inBook = false
    else {
      if (inBook) info.bookPlies = i
      if (hit >= 0) {
        ;[info.eco, info.family, info.variation] = names[hit]
        info.trail[i] = openingName(info)
      }
    }
  }
  return info
}

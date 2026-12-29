import { importPgn, type ImportedGame } from '../chess/pgn'

const API = 'https://api.chess.com/pub/player'
const UNREACHABLE = 'Chess.com lässt den Abruf gerade nicht zu. Versuch es in ein paar Minuten noch einmal oder lade deine Partien dort als PGN herunter und füge sie hier ein.'

async function request(url: string, signal?: AbortSignal): Promise<any> {
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error(navigator.onLine ? UNREACHABLE : 'Keine Internetverbindung. Zum Importieren musst du online sein.')
  }
  if (response.status === 404) throw new Error('Diesen Namen gibt es bei Chess.com nicht. Prüf die Schreibweise.')
  if (response.status === 429) throw new Error('Chess.com bremst gerade zu viele Anfragen. Warte eine Minute und versuch es erneut.')
  if (response.status === 403) throw new Error(UNREACHABLE)
  if (!response.ok) throw new Error(`Chess.com antwortet mit Fehler ${response.status}. Versuch es später noch einmal.`)
  return response.json()
}

export interface RecentGames {
  /** Neueste zuerst */
  games: ImportedGame[]
  errors: string[]
  /** Übersprungene Varianten wie Chess960 */
  variants: number
}

interface ApiGame {
  rules?: string
  pgn?: string
  end_time?: number
}

/**
 * Holt die letzten `count` Standardpartien. Chess.com liefert nur ganze Monate, deshalb geht
 * die Suche vom neuesten Monat rückwärts, bis genug Partien beisammen sind.
 */
export async function fetchRecent(username: string, count: number, options: { signal?: AbortSignal; onProgress?: (share: number) => void } = {}): Promise<RecentGames> {
  const name = username.trim()
  const base = `${API}/${encodeURIComponent(name.toLowerCase())}/games`
  const { archives = [] } = (await request(`${base}/archives`, options.signal)) as { archives?: string[] }
  const months = archives.map((url) => /(\d{4}\/\d{2})$/.exec(url)?.[1]).filter((m) => m !== undefined).reverse()

  const found: string[] = []
  let variants = 0
  for (const month of months) {
    if (found.length >= count) break
    const games = ((await request(`${base}/${month}`, options.signal)).games ?? []) as ApiGame[]
    for (const g of games.sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0))) {
      if (found.length >= count) break
      if (g.rules === 'chess' && g.pgn) found.push(g.pgn)
      else variants++
    }
    options.onProgress?.(Math.min(1, found.length / count) * 0.6)
  }
  if (!found.length) throw new Error(`Zu „${name}“ gibt es bei Chess.com noch keine Partien.`)
  const { games, errors } = await importPgn(found.join('\n\n'), {
    usernames: [name],
    onProgress: (done, total) => options.onProgress?.(0.6 + (done / total) * 0.4),
  })
  return { games, errors, variants }
}

import { importPgn, type ImportedGame } from '../chess/pgn'

const API = 'https://api.chess.com/pub/player'

export interface Month {
  year: number
  month: number
}
export const monthKey = (m: Month) => `${m.year}/${String(m.month).padStart(2, '0')}`

const UNREACHABLE = 'Chess.com lässt den Abruf gerade nicht zu. Versuch es in ein paar Minuten noch einmal oder lade deine Partien dort als PGN herunter und importiere sie hier unter „PGN“.'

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
  if (!response.ok) throw new Error(`Chess.com antwortet mit Fehler ${response.status}.`)
  return response.json()
}

/** Alle Monate, in denen der Spieler Partien hat, neueste zuerst. */
export async function fetchMonths(username: string, signal?: AbortSignal): Promise<Month[]> {
  const data = await request(`${API}/${encodeURIComponent(username.trim().toLowerCase())}/games/archives`, signal)
  return ((data.archives ?? []) as string[])
    .map((url) => /(\d{4})\/(\d{2})$/.exec(url))
    .filter((m) => m !== null)
    .map((m) => ({ year: Number(m[1]), month: Number(m[2]) }))
    .reverse()
}

export interface MonthImport {
  games: ImportedGame[]
  errors: string[]
  /** Übersprungene Varianten wie Chess960 oder Bughouse */
  variants: number
}

export async function fetchMonth(username: string, month: Month, options: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}): Promise<MonthImport> {
  const data = await request(`${API}/${encodeURIComponent(username.trim().toLowerCase())}/games/${monthKey(month)}`, options.signal)
  const all = (data.games ?? []) as { rules?: string; pgn?: string }[]
  const standard = all.filter((g) => g.rules === 'chess' && g.pgn)
  const { games, errors } = await importPgn(standard.map((g) => g.pgn).join('\n\n'), { usernames: [username], onProgress: options.onProgress })
  return { games, errors, variants: all.length - standard.length }
}

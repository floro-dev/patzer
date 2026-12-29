import { plural } from '../format'
import { fetchRecent } from './chesscom'
import { addGames, library } from './library'
import { settings, updateSettings } from './settings'

const PAUSE = 2 * 60_000
let last = 0

/**
 * Sucht still nach neuen Partien. Fehler bleiben unsichtbar, denn niemand hat den Abgleich angefordert;
 * über „Neue Partien holen“ gibt es weiterhin eine klare Meldung.
 */
export async function syncGames(now = Date.now()): Promise<void> {
  const { usernames, syncedUntil } = settings.get()
  const { ready, games } = library.get()
  if (!ready || !games.length || !usernames[0] || !navigator.onLine || now - last < PAUSE) return
  last = now
  // Vor dem ersten Abgleich gilt die neueste schon vorhandene Partie als Grenze.
  const since = syncedUntil || Math.max(0, ...games.filter((g) => g.source === 'chesscom').map((g) => g.date / 1000))
  if (!since) return
  try {
    const result = await fetchRecent(usernames[0], 50, { since })
    const { added } = await addGames(result.games)
    if (result.newest) updateSettings({ syncedUntil: Math.max(since, result.newest.end) })
    if (added.length) library.set({ notice: { text: `${plural(added.length, 'neue Partie', 'neue Partien')} geladen.` } })
  } catch {
    // Beim nächsten Öffnen wird es erneut versucht.
  }
}

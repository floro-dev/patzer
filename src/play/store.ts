import { createStore } from '../data/store'
import { addGames, library } from '../data/library'
import { settings } from '../data/settings'
import type { Animal } from '../trainer/Figure'
import { PERSONAS } from '../trainer/personas'
import { stateOf, toLibrary, type PlayedGame } from './game'

const KEY = 'chesscompanion-play'

function load(): PlayedGame | null {
  try {
    const game = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PlayedGame | null
    if (game) stateOf(game)
    return game
  } catch {
    return null
  }
}

/** Die laufende oder zuletzt gespielte Partie. Sie übersteht, dass iOS die App im Hintergrund beendet. */
export const match = createStore<{ game: PlayedGame | null }>({ game: load() })

export function updateMatch(game: PlayedGame | null) {
  match.set({ game })
  try {
    if (game) localStorage.setItem(KEY, JSON.stringify(game))
    else localStorage.removeItem(KEY)
  } catch {
    // Privater Modus: Die Partie gilt dann nur für diese Sitzung.
  }
}

export function startMatch(animal: Animal, elo: number, color: 'w' | 'b' | 'random') {
  updateMatch({ animal, elo, me: color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color, moves: [], startedAt: Date.now() })
}

/** Legt die beendete Partie in die Partienliste. Ohne eigenen Zug gibt es nichts zu speichern. */
export async function saveMatch(): Promise<void> {
  const { game } = match.get()
  if (!game || game.savedAs || game.moves.length < 2 || !stateOf(game).end) return
  const entry = await toLibrary(game, PERSONAS[game.animal].name, settings.get().usernames[0] || 'Du')
  await addGames([entry])
  const now = match.get().game
  if (now?.startedAt === game.startedAt) updateMatch({ ...now, savedAs: entry.meta.id })
}

/** Letzte eigene Wertung bei Chess.com, als Startwert für die Stärke */
export function myRating(): number | null {
  const g = library.get().games.find((x) => x.source === 'chesscom' && x.myColor)
  return g ? ((g.myColor === 'w' ? g.white : g.black).rating ?? null) : null
}

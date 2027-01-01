import { useSyncExternalStore } from 'react'

export type Route =
  | { view: 'home' } | { view: 'games' } | { view: 'import' } | { view: 'pgn' } | { view: 'settings' }
  | { view: 'overview'; id: string } | { view: 'walk'; id: string; ply: number }
  | { view: 'training' } | { view: 'opening' | 'setup' | 'positions'; id: string } | { view: 'replies'; id: string; from?: string }
  | { view: 'stats' } | { view: 'openingStats' } | { view: 'explorer' } | { view: 'practice'; gameId?: string } | { view: 'tactics' }
  | { view: 'play' } | { view: 'match' }

/** Hash-Routen, weil statische Hoster wie GitHub Pages keine Umleitungen kennen. */
export function parseRoute(hash: string): Route {
  const [view, a, b, c] = hash.replace(/^#\/?/, '').split('/')
  const arg = a ? decodeURIComponent(a) : undefined
  switch (view) {
    case 'partien': return { view: 'games' }
    case 'partie': return !arg ? { view: 'games' } : b === undefined ? { view: 'overview', id: arg } : { view: 'walk', id: arg, ply: Number(b) || 0 }
    case 'import': return { view: 'import' }
    case 'pgn': return { view: 'pgn' }
    case 'eroeffnungen':
      if (!arg) return { view: 'training' }
      if (b === 'antworten') return { view: 'replies', id: arg, from: c ? decodeURIComponent(c) : undefined }
      return { view: b === 'aufbau' ? 'setup' : b === 'stellungen' ? 'positions' : 'opening', id: arg }
    case 'statistik': return { view: arg === 'brett' ? 'explorer' : arg === 'eroeffnungen' ? 'openingStats' : 'stats' }
    case 'taktik': return { view: 'tactics' }
    case 'spielen': return arg === 'partie' ? { view: 'match' } : { view: 'play' }
    case 'ueben': return { view: 'practice', gameId: arg }
    case 'einstellungen': return { view: 'settings' }
    default: return { view: 'home' }
  }
}

export const href = {
  home: '#/', games: '#/partien', import: '#/import', pgn: '#/pgn', training: '#/eroeffnungen', stats: '#/statistik', openingStats: '#/statistik/eroeffnungen', explorer: '#/statistik/brett', settings: '#/einstellungen', tactics: '#/taktik', play: '#/spielen', match: '#/spielen/partie',
  opening: (id: string) => `#/eroeffnungen/${id}`,
  setup: (id: string) => `#/eroeffnungen/${id}/aufbau`,
  /** `from`: Kennung einer Stellung, bei der die Übung einsteigen soll */
  replies: (id: string, from?: string) => `#/eroeffnungen/${id}/antworten${from ? `/${encodeURIComponent(from)}` : ''}`,
  positions: (id: string) => `#/eroeffnungen/${id}/stellungen`,
  overview: (id: string) => `#/partie/${encodeURIComponent(id)}`,
  walk: (id: string, ply: number) => `#/partie/${encodeURIComponent(id)}/${ply}`,
  practice: (gameId?: string) => `#/ueben${gameId ? `/${encodeURIComponent(gameId)}` : ''}`,
}
export const go = (to: string) => { location.hash = to }

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash)

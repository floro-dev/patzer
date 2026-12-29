import { useSyncExternalStore } from 'react'

export type Route =
  | { view: 'games' } | { view: 'import' } | { view: 'pgn' } | { view: 'settings' }
  | { view: 'overview'; id: string } | { view: 'walk'; id: string; ply: number }
  | { view: 'openings' } | { view: 'explorer' } | { view: 'practice'; gameId?: string }

/** Hash-Routen, weil statische Hoster wie GitHub Pages keine Umleitungen kennen. */
export function parseRoute(hash: string): Route {
  const [view, a, b] = hash.replace(/^#\/?/, '').split('/')
  const arg = a ? decodeURIComponent(a) : undefined
  switch (view) {
    case 'partie': return !arg ? { view: 'games' } : b === undefined ? { view: 'overview', id: arg } : { view: 'walk', id: arg, ply: Number(b) || 0 }
    case 'import': return { view: 'import' }
    case 'pgn': return { view: 'pgn' }
    case 'eroeffnungen': return arg === 'brett' ? { view: 'explorer' } : { view: 'openings' }
    case 'ueben': return { view: 'practice', gameId: arg }
    case 'einstellungen': return { view: 'settings' }
    default: return { view: 'games' }
  }
}

export const href = {
  games: '#/', import: '#/import', pgn: '#/pgn', openings: '#/eroeffnungen', explorer: '#/eroeffnungen/brett', settings: '#/einstellungen',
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

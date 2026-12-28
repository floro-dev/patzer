import { useSyncExternalStore } from 'react'

export type Route =
  | { view: 'games' } | { view: 'import' } | { view: 'review'; id: string; ply?: number }
  | { view: 'openings' } | { view: 'puzzles'; gameId?: string } | { view: 'settings' }

/** Hash-Routen, weil statische Hoster wie GitHub Pages keine Umleitungen kennen. */
export function parseRoute(hash: string): Route {
  const [view, ...rest] = hash.replace(/^#\/?/, '').split('/')
  const arg = rest[0] ? decodeURIComponent(rest[0]) : undefined
  switch (view) {
    case 'partie': return arg ? { view: 'review', id: arg, ply: rest[1] ? Number(rest[1]) : undefined } : { view: 'games' }
    case 'import': return { view: 'import' }
    case 'eroeffnungen': return { view: 'openings' }
    case 'aufgaben': return { view: 'puzzles', gameId: arg }
    case 'einstellungen': return { view: 'settings' }
    default: return { view: 'games' }
  }
}

export const href = {
  games: '#/', import: '#/import', openings: '#/eroeffnungen', settings: '#/einstellungen',
  review: (id: string, ply?: number) => `#/partie/${encodeURIComponent(id)}${ply === undefined ? '' : `/${ply}`}`,
  puzzles: (gameId?: string) => `#/aufgaben${gameId ? `/${encodeURIComponent(gameId)}` : ''}`,
}
export const go = (to: string) => { location.hash = to }

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash)

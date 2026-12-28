import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, Icon, Progress, type IconName } from './components/ui'
import { library, loadLibrary, queue, stopQueue } from './data/library'
import { settings } from './data/settings'
import { href, parseRoute, useHash, type Route } from './router'
import { GamesView } from './views/GamesView'
import { ImportView } from './views/ImportView'
import { OpeningsView } from './views/OpeningsView'
import { PuzzlesView } from './views/PuzzlesView'
import { ReviewView } from './views/ReviewView'
import { SettingsView } from './views/SettingsView'

const TABS: { views: Route['view'][]; to: string; label: string; icon: IconName }[] = [
  { views: ['games', 'import'], to: href.games, label: 'Partien', icon: 'games' },
  { views: ['openings'], to: href.openings, label: 'Eröffnungen', icon: 'openings' },
  { views: ['puzzles'], to: href.puzzles(), label: 'Aufgaben', icon: 'puzzles' },
  { views: ['settings'], to: href.settings, label: 'Einstellungen', icon: 'settings' },
]

function useTheme() {
  const { theme } = settings.use()
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: light)')
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

function QueueStatus() {
  const { current, pending, finished } = queue.use()
  const { games } = library.use()
  if (!current) return null
  const game = games.find((g) => g.id === current.id)
  const total = finished + pending.length + 1
  return (
    <div className="border-t border-line bg-raised px-4 py-2">
      <div className="mx-auto flex max-w-2xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="mb-1 truncate text-[15px]"><b>Analyse {finished + 1} von {total}</b>{game && <span className="text-muted"> {game.white.name} – {game.black.name}</span>}</p>
          <Progress value={current.done / current.total} />
        </div>
        <Button variant="secondary" onClick={stopQueue}>Stopp</Button>
      </div>
    </div>
  )
}

function UpdatePrompt() {
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW()
  if (!ready) return null
  return (
    <div role="status" className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+8px)] z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl bg-control p-3 shadow-xl">
      <span className="flex-1">Eine neue Version ist da.</span>
      <Button variant="quiet" onClick={() => setReady(false)}>Später</Button>
      <Button onClick={() => void updateServiceWorker(true)}>Aktualisieren</Button>
    </div>
  )
}

export function App() {
  const route = parseRoute(useHash())
  useTheme()
  useEffect(() => void loadLibrary(), [])
  useEffect(() => { if (route.view !== 'review') scrollTo(0, 0) }, [route.view])

  return (
    <>
      {/* Die iPhone-Statusleiste hat weiße Schrift, deshalb bleibt der Streifen darunter immer dunkel. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-[#1f1b29]" />
      <UpdatePrompt />
      {route.view === 'games' && <GamesView />}
      {route.view === 'import' && <ImportView />}
      {route.view === 'review' && <ReviewView id={route.id} startPly={route.ply} />}
      {route.view === 'openings' && <OpeningsView />}
      {route.view === 'puzzles' && <PuzzlesView key={route.gameId ?? 'all'} gameId={route.gameId} />}
      {route.view === 'settings' && <SettingsView />}
      {route.view !== 'review' && (
        <div className="fixed inset-x-0 bottom-0 z-30">
          <QueueStatus />
          <nav aria-label="Hauptbereiche" className="border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto grid max-w-2xl grid-cols-4">
              {TABS.map((t) => {
                const active = t.views.includes(route.view)
                return (
                  <a key={t.to} href={t.to} aria-current={active ? 'page' : undefined} className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[13px] leading-tight ${active ? 'font-bold text-primary' : 'font-medium text-muted'}`}>
                    <Icon name={t.icon} />{t.label}
                  </a>
                )
              })}
            </div>
          </nav>
        </div>
      )}
    </>
  )
}

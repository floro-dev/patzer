import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, Icon, type IconName } from './components/ui'
import { library, loadLibrary } from './data/library'
import { settings } from './data/settings'
import { href, parseRoute, useHash, type Route } from './router'
import { GamesView } from './views/GamesView'
import { ImportView, PgnView } from './views/ImportView'
import { ExplorerView, OpeningsView } from './views/OpeningsView'
import { OverviewView } from './views/OverviewView'
import { PracticeView } from './views/PracticeView'
import { SettingsView } from './views/SettingsView'
import { WalkView } from './views/WalkView'

const TABS: { view: Route['view']; to: string; label: string; icon: IconName }[] = [
  { view: 'games', to: href.games, label: 'Partien', icon: 'games' },
  { view: 'practice', to: href.practice(), label: 'Üben', icon: 'practice' },
  { view: 'openings', to: href.openings, label: 'Eröffnungen', icon: 'openings' },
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

function UpdatePrompt() {
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW()
  if (!ready) return null
  return (
    <aside role="status" className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+88px)] z-50 mx-auto grid max-w-[480px] gap-3 rounded-m border border-edge bg-surface p-4">
      <p className="font-semibold">Eine neue Version ist da.</p>
      <div className="grid grid-cols-2 gap-3">
        <Button onClick={() => setReady(false)}>Später</Button>
        <Button variant="primary" className="min-h-12" onClick={() => void updateServiceWorker(true)}>Aktualisieren</Button>
      </div>
    </aside>
  )
}

function Screen({ route }: { route: Route }) {
  switch (route.view) {
    case 'games': return <GamesView />
    case 'import': return <ImportView />
    case 'pgn': return <PgnView />
    case 'overview': return <OverviewView id={route.id} />
    case 'walk': return <WalkView id={route.id} ply={route.ply} />
    case 'openings': return <OpeningsView />
    case 'explorer': return <ExplorerView />
    case 'practice': return <PracticeView key={route.gameId ?? 'all'} gameId={route.gameId} />
    case 'settings': return <SettingsView />
  }
}

export function App() {
  const route = parseRoute(useHash())
  const { games } = library.use()
  useTheme()
  useEffect(() => void loadLibrary(), [])
  useEffect(() => { scrollTo(0, 0) }, [route.view])
  // Die Hauptnavigation erscheint nur auf den drei Startseiten. Unterseiten haben einen Zurück-Link.
  const tabs = games.length > 0 && TABS.some((t) => t.view === route.view) && !(route.view === 'practice' && route.gameId)

  return (
    <>
      <Screen route={route} />
      <UpdatePrompt />
      {tabs && (
        <nav aria-label="Hauptbereiche" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto grid max-w-[600px] grid-cols-3">
            {TABS.map((t) => (
              <li key={t.to}>
                <a href={t.to} aria-current={t.view === route.view ? 'page' : undefined}
                  className="flex min-h-16 flex-col items-center justify-center gap-1 text-caption font-medium text-muted no-underline transition-colors duration-100 hover:text-text focus-visible:-outline-offset-2 aria-[current=page]:font-bold aria-[current=page]:text-text">
                  <Icon name={t.icon} />{t.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  )
}

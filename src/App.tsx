import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, Icon, type IconName } from './components/ui'
import { library, loadLibrary } from './data/library'
import { settings } from './data/settings'
import { syncGames } from './data/sync'
import { TrainerWelcome } from './trainer/Trainer'
import { href, parseRoute, useHash, type Route } from './router'
import { openingById } from './training/openings'
import { HomeView } from './views/HomeView'
import { GamesView } from './views/GamesView'
import { ImportView, PgnView } from './views/ImportView'
import { InsightsView } from './views/InsightsView'
import { ExplorerView, OpeningStatsView } from './views/StatsView'
import { RepliesLesson, SetupLesson } from './views/LessonView'
import { OverviewView } from './views/OverviewView'
import { PracticeView } from './views/PracticeView'
import { MatchView, PlayView } from './views/PlayView'
import { SettingsView } from './views/SettingsView'
import { TacticsView } from './views/TacticsView'
import { OpeningView, PositionsView, TrainingView, UnknownOpening } from './views/TrainingView'
import { WalkView } from './views/WalkView'

const TABS: { view: Route['view']; to: string; label: string; icon: IconName }[] = [
  { view: 'home', to: href.home, label: 'Start', icon: 'home' },
  { view: 'games', to: href.games, label: 'Partien', icon: 'games' },
  { view: 'play', to: href.play, label: 'Spielen', icon: 'play' },
  { view: 'practice', to: href.practice(), label: 'Üben', icon: 'practice' },
  { view: 'stats', to: href.stats, label: 'Statistik', icon: 'stats' },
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
    case 'home': return <HomeView />
    case 'games': return <GamesView />
    case 'import': return <ImportView />
    case 'pgn': return <PgnView />
    case 'overview': return <OverviewView id={route.id} />
    case 'walk': return <WalkView id={route.id} ply={route.ply} />
    case 'training': return <TrainingView />
    case 'opening':
    case 'setup':
    case 'positions':
    case 'replies': {
      const def = openingById(route.id)
      if (!def) return <UnknownOpening />
      switch (route.view) {
        case 'opening': return <OpeningView key={def.id} def={def} />
        case 'setup': return <SetupLesson key={def.id} def={def} />
        case 'positions': return <PositionsView key={def.id} def={def} />
        case 'replies': return <RepliesLesson key={def.id + route.from} def={def} from={route.from} />
      }
    }
    case 'stats': return <InsightsView />
    case 'openingStats': return <OpeningStatsView />
    case 'explorer': return <ExplorerView />
    case 'practice': return <PracticeView key={route.gameId ?? 'all'} gameId={route.gameId} />
    case 'tactics': return <TacticsView />
    case 'play': return <PlayView />
    case 'match': return <MatchView />
    case 'settings': return <SettingsView />
  }
}

export function App() {
  const route = parseRoute(useHash())
  const { ready } = library.use()
  const { trainer, practice } = settings.use()
  useTheme()
  useEffect(() => void loadLibrary(), [])
  // Neue Partien von selbst holen: beim Start und jedes Mal, wenn die App wieder nach vorn kommt.
  useEffect(() => {
    if (!ready) return
    const check = () => { if (document.visibilityState === 'visible') void syncGames() }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [ready])
  useEffect(() => { scrollTo(0, 0) }, [route.view])
  // Die Hauptnavigation erscheint nur auf den Startseiten. Unterseiten haben einen Zurück-Link.
  // „Üben“ und „Statistik“ haben eigene Reiter. „Üben“ merkt sich, wo man zuletzt war.
  const area = route.view === 'tactics' || route.view === 'training' ? 'practice' : route.view === 'openingStats' ? 'stats' : route.view
  const tabs = ready && trainer !== null && TABS.some((t) => t.view === area) && !(route.view === 'practice' && route.gameId)

  return (
    <>
      {trainer === null ? <TrainerWelcome /> : <Screen route={route} />}
      <UpdatePrompt />
      {tabs && (
        <nav aria-label="Hauptbereiche" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto grid max-w-[600px] grid-cols-5">
            {TABS.map((t) => (
              <li key={t.to}>
                <a href={t.view === 'practice' ? { own: href.practice(), tactics: href.tactics, openings: href.training }[practice] : t.to} aria-current={t.view === area ? 'page' : undefined}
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

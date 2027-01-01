import { useEffect, useMemo } from 'react'
import { APP_NAME } from '../appName'
import { InstallHint } from '../components/InstallHint'
import { Icon, IconLink, LinkButton, Notice, Page, type IconName } from '../components/ui'
import { overview, PATTERN, trend } from '../data/insights'
import { library, queue } from '../data/library'
import { settings } from '../data/settings'
import { tactics } from '../data/tactics'
import { progress } from '../data/training'
import { percent, plural } from '../format'
import { stateOf } from '../play/game'
import { match } from '../play/store'
import { href } from '../router'
import { Speech } from '../trainer/Trainer'
import { PERSONAS } from '../trainer/personas'

interface Tip {
  title: string
  text: string
  to: string
  action: string
}

/** Startseite: ein Vorschlag, was sich gerade lohnt, und der direkte Weg in jeden Bereich. */
export function HomeView() {
  const { ready, failed, games, puzzles, notice } = library.use()
  const { current } = queue.use()
  const { game } = match.use()
  const { rating } = tactics.use()
  const { boxes } = progress.use()
  const { opponent, opponentElo } = settings.use()
  // Die Rückmeldung zum Import verschwindet beim Verlassen der Seite.
  useEffect(() => () => { if (library.get().notice) library.set({ notice: null }) }, [])
  const top = useMemo(() => { const o = overview(games); return o.games >= 3 ? o.patterns[0] : undefined }, [games])
  const course = useMemo(() => trend(games), [games])
  if (!ready) return <main className="grid min-h-dvh place-items-center text-muted" aria-busy><span className="spinner" role="status" aria-label="Lädt" /></main>

  const fresh = games.filter((g) => !g.summary)
  const due = puzzles.filter((p) => p.due <= Date.now()).length
  const learned = Object.values(boxes).filter((b) => b >= 1).length
  const running = game && !stateOf(game).end ? game : null
  const newest = fresh[0]

  const tip: Tip = running ? { title: 'Da war noch was', text: `Deine Partie gegen ${PERSONAS[running.animal].name} läuft noch.`, to: href.match, action: 'Weiterspielen' }
    : !games.length ? { title: 'Schön, dass du da bist', text: 'Hol deine Partien, dann zeige ich dir deine Fehler.', to: href.import, action: 'Partien holen' }
      : newest && newest === games[0] && !current ? { title: 'Neue Partie', text: `Schauen wir uns an, wie es gegen ${(newest.myColor === 'b' ? newest.white : newest.black).name} lief?`, to: href.overview(newest.id), action: 'Partie ansehen' }
        : due > 0 ? { title: 'Zeit zum Üben', text: `${plural(due, 'Fehler wartet', 'Fehler warten')} darauf, dass du es besser machst.`, to: href.practice(), action: 'Fehler üben' }
          : top ? { title: 'Daran arbeiten wir', text: `${PATTERN[top.pattern].title}: Das kam in ${top.games} Partien vor.`, to: href.stats, action: 'Auswertung ansehen' }
            : { title: 'Bereit?', text: 'Eine Aufgabe geht immer.', to: href.tactics, action: 'Taktik üben' }

  const tiles: { to: string; icon: IconName; label: string; text: string }[] = [
    { to: href.games, icon: 'games', label: 'Partien', text: !games.length ? 'Noch keine' : fresh.length ? `${fresh.length} neu` : `${games.length} analysiert` },
    { to: href.play, icon: 'play', label: 'Spielen', text: opponent && opponentElo ? `${PERSONAS[opponent].name}, ${opponentElo} Elo` : 'Gegen die Trainer' },
    { to: href.practice(), icon: 'repeat', label: 'Meine Fehler', text: due ? `${due} offen` : puzzles.length ? 'Alles gelöst' : 'Noch keine' },
    { to: href.tactics, icon: 'practice', label: 'Taktik', text: `Wertung ${rating}` },
    { to: href.training, icon: 'openings', label: 'Eröffnungen', text: learned ? plural(learned, 'Stellung sitzt', 'Stellungen sitzen') : 'Aussuchen und lernen' },
    { to: href.stats, icon: 'stats', label: 'Statistik', text: course ? `Genauigkeit ${percent(course.points.at(-1)!.average)}` : 'Deine Fehlermuster' },
  ]
  return (
    <Page title={APP_NAME} action={<IconLink href={href.settings} icon="settings" label="Einstellungen" />}>
      <InstallHint />
      {failed && <div className="mb-4"><Notice tone="error">{failed}</Notice></div>}
      {notice && <div className="mb-4"><Notice>{notice.text}</Notice></div>}
      <section className="mb-8">
        <Speech mood={running ? 'good' : 'great'} play={tip.action} below={<LinkButton variant="primary" href={tip.to} className="w-full">{tip.action}</LinkButton>}>
          <h2 className="font-bold">{tip.title}</h2>
          <p>{tip.text}</p>
        </Speech>
      </section>
      <nav aria-label="Alle Bereiche">
        <ul className="grid grid-cols-2 gap-3">
          {tiles.map((t) => (
            <li key={t.label}>
              <a href={t.to} className="grid min-h-28 content-between gap-3 rounded-m border border-edge bg-surface p-4 no-underline transition-colors duration-100 hover:bg-raised active:bg-raised">
                <Icon name={t.icon} size={28} />
                <span className="min-w-0"><span className="block font-bold">{t.label}</span><span className="block truncate text-small text-muted">{t.text}</span></span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </Page>
  )
}

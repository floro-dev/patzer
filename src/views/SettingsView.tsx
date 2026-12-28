import { useEffect, useRef, useState, type ReactNode } from 'react'
import { APP_NAME } from '../appName'
import { InstallHint } from '../components/InstallHint'
import { MoveText } from '../components/MoveText'
import { Button, Notice, Page, Segmented } from '../components/ui'
import { exportBackup, restoreBackup } from '../data/db'
import { library, loadLibrary, wipe } from '../data/library'
import { settings, updateSettings } from '../data/settings'
import { LEVELS, type AnalysisLevel } from '../engine/analyzeGame'
import { plural } from '../format'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-t border-line py-5"><h2 className="mb-3 text-xl font-bold">{title}</h2>{children}</section>
}

export function SettingsView() {
  const s = settings.use()
  const { games, puzzles } = library.use()
  const [names, setNames] = useState(s.usernames.join(', '))
  const [storage, setStorage] = useState<{ used: number; persisted: boolean } | null>(null)
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [confirm, setConfirm] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void (async () => {
      const [estimate, persisted] = await Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()])
      if (estimate) setStorage({ used: (estimate.usage ?? 0) / 1e6, persisted: !!persisted })
    })().catch(() => {})
  }, [games.length])

  const backup = async () => {
    try {
      const name = `patzer-${new Date().toISOString().slice(0, 10)}.json`
      const data = new File([JSON.stringify(await exportBackup())], name, { type: 'application/json' })
      if (navigator.canShare?.({ files: [data] }) && navigator.maxTouchPoints > 0) await navigator.share({ files: [data] })
      else {
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(data), download: name })
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      }
      setMessage({ tone: 'info', text: 'Sicherung erstellt.' })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage({ tone: 'error', text: 'Die Sicherung konnte nicht erstellt werden.' })
    }
  }
  const restore = async (f: File) => {
    try {
      const n = await restoreBackup(JSON.parse(await f.text()))
      await loadLibrary()
      setMessage({ tone: 'info', text: `${plural(n, 'Partie', 'Partien')} wiederhergestellt.` })
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof SyntaxError ? 'Diese Datei ist keine gültige Sicherung.' : (e as Error).message })
    }
  }

  return (
    <Page title="Einstellungen">
      <Section title="Spielername">
        <label htmlFor="names" className="mb-1 block text-muted">Deine Namen, mit Komma getrennt. Daran erkennt die App deine Farbe.</label>
        <input id="names" value={names} onChange={(e) => setNames(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          onBlur={() => updateSettings({ usernames: names.split(',').map((n) => n.trim()).filter(Boolean) })} className="min-h-11 w-full rounded-lg border border-line bg-raised px-3" />
      </Section>
      <Section title="Analyse">
        <Segmented<AnalysisLevel> label="Gründlichkeit" value={s.level} onChange={(level) => updateSettings({ level })}
          options={(Object.keys(LEVELS) as AnalysisLevel[]).map((value) => ({ value, label: LEVELS[value].label }))} />
        <p className="mt-2 text-muted">{LEVELS[s.level].hint}. Lass die App während der Analyse geöffnet, iOS hält sie im Hintergrund an.</p>
      </Section>
      <Section title="Darstellung">
        <div className="space-y-4">
          <div>
            <Segmented label="Farbschema" value={s.theme} onChange={(theme) => updateSettings({ theme })} options={[{ value: 'dark', label: 'Dunkel' }, { value: 'light', label: 'Hell' }, { value: 'system', label: 'Wie iPhone' }]} />
          </div>
          <div>
            <Segmented label="Notation" value={s.notation} onChange={(notation) => updateSettings({ notation })} options={[{ value: 'de', label: 'Deutsch' }, { value: 'figurine', label: 'Figuren' }, { value: 'en', label: 'Englisch' }]} />
            <p className="mt-2 text-muted">So sehen Züge aus: <MoveText text="⟦Nxf7⟧ ⟦Qh5+⟧ ⟦Bc4⟧" /></p>
          </div>
          <label className="flex min-h-11 items-center justify-between gap-4">
            <span>Koordinaten am Brett</span>
            <input type="checkbox" checked={s.coordinates} onChange={(e) => updateSettings({ coordinates: e.target.checked })} className="size-6 accent-(--primary)" />
          </label>
        </div>
      </Section>
      <Section title="Deine Daten">
        <p className="mb-3 text-muted">
          {plural(games.length, 'Partie', 'Partien')} und {plural(puzzles.length, 'Aufgabe', 'Aufgaben')} liegen nur auf diesem Gerät{storage ? `, belegt sind rund ${storage.used.toFixed(0)} MB` : ''}.
          Es gibt kein Konto und keinen Server. Sichere sie ab und zu als Datei, vor allem vor einem Gerätewechsel.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={backup} disabled={!games.length}>Sicherung speichern</Button>
          <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f) }} />
          <Button variant="secondary" onClick={() => file.current?.click()}>Sicherung laden</Button>
          <Button variant="danger" disabled={!games.length} onClick={() => { if (!confirm) return setConfirm(true); setConfirm(false); void wipe().then(() => setMessage({ tone: 'info', text: 'Alle Partien, Analysen und Aufgaben sind gelöscht.' })) }}>
            {confirm ? 'Wirklich alles löschen?' : 'Alles löschen'}
          </Button>
        </div>
        {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
      </Section>
      <Section title="Installieren"><InstallHint always /></Section>
      <Section title="Über">
        <p className="text-muted">
          {APP_NAME} nutzt <a className="underline" href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> (GPLv3), das Eröffnungsbuch von <a className="underline" href="https://github.com/lichess-org/chess-openings">Lichess</a> (CC0) und
          Figuren von Maxime Chupin (GPLv3). Freie Software unter der GPLv3, ohne Verbindung zu Chess.com oder Chessigma.
        </p>
      </Section>
    </Page>
  )
}

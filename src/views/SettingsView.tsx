import { updateMatch } from '../play/store'
import { useEffect, useRef, useState } from 'react'
import { APP_NAME } from '../appName'
import { InstallSteps } from '../components/InstallHint'
import { MoveText } from '../components/MoveText'
import { Button, Choice, Disclosure, Field, Notice, Page, Switch } from '../components/ui'
import { exportBackup, restoreBackup } from '../data/db'
import { library, loadLibrary, wipe } from '../data/library'
import { settings, updateSettings } from '../data/settings'
import { LEVELS, type AnalysisLevel } from '../engine/analyzeGame'
import { plural } from '../format'
import { href } from '../router'
import { TrainerChoice } from '../trainer/Trainer'

export function SettingsView() {
  const s = settings.use()
  const { games, puzzles } = library.use()
  const [names, setNames] = useState(s.usernames.join(', '))
  const [storage, setStorage] = useState<{ used: number } | null>(null)
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [confirm, setConfirm] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void (async () => {
      const estimate = await navigator.storage?.estimate?.()
      if (estimate) setStorage({ used: (estimate.usage ?? 0) / 1e6 })
    })().catch(() => {})
  }, [games.length])

  const backup = async () => {
    try {
      const name = `chesscompanion-${new Date().toISOString().slice(0, 10)}.json`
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
    <Page title="Einstellungen" back={{ href: href.home, label: 'Start' }}>
      <div className="mb-8 grid gap-8">
        <section>
          <h2 className="mb-2 font-semibold">Dein Trainer</h2>
          <TrainerChoice value={s.trainer ?? 'none'} onChange={(trainer) => updateSettings({ trainer })} />
          {s.trainer !== 'none' && <Button variant="quiet" className="mt-2 w-full" onClick={() => updateSettings({ trainer: 'none' })}>Ohne Trainer spielen</Button>}
        </section>
        <Field label="Dein Chess.com-Name" value={names} onChange={(e) => setNames(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          hint="Daran erkennt die App deine Farbe. Mehrere Namen trennst du mit Komma." onBlur={() => updateSettings({ usernames: names.split(',').map((n) => n.trim()).filter(Boolean) })} />
        <div>
          <Choice<AnalysisLevel> label="Analyse" value={s.level} onChange={(level) => updateSettings({ level })} options={(Object.keys(LEVELS) as AnalysisLevel[]).map((value) => ({ value, label: LEVELS[value].label }))} />
          <p className="mt-2 text-small text-muted">{LEVELS[s.level].hint}. Lass die App dabei offen, im Hintergrund hält das iPhone sie an.</p>
        </div>
        <Choice label="Farbschema" value={s.theme} onChange={(theme) => updateSettings({ theme })} options={[{ value: 'dark', label: 'Dunkel' }, { value: 'light', label: 'Hell' }, { value: 'system', label: 'Automatisch' }]} />
        <div>
          <Choice label="Schreibweise der Züge" value={s.notation} onChange={(notation) => updateSettings({ notation })} options={[{ value: 'de', label: 'Deutsch' }, { value: 'figurine', label: 'Figuren' }, { value: 'en', label: 'Englisch' }]} />
          <p className="mt-2 text-small text-muted">Beispiel: <MoveText text="⟦Nxf7⟧ ⟦Qh5+⟧ ⟦Bc4⟧" /></p>
        </div>
        <Switch label="Koordinaten am Brett" checked={s.coordinates} onChange={(coordinates) => updateSettings({ coordinates })} />
      </div>

      <Disclosure title="Deine Daten">
        <p className="mb-4 text-muted">
          {plural(games.length, 'Partie', 'Partien')} und {plural(puzzles.length, 'Aufgabe', 'Aufgaben')} liegen nur auf diesem Gerät{storage ? `, rund ${Math.max(1, Math.round(storage.used))} MB` : ''}.
          Sichere sie vor einem Gerätewechsel als Datei.
        </p>
        <div className="grid gap-3">
          <Button onClick={backup} disabled={!games.length}>Sicherung speichern</Button>
          <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f) }} />
          <Button onClick={() => file.current?.click()}>Sicherung laden</Button>
          <Button variant="danger" disabled={!games.length} onClick={() => { if (!confirm) return setConfirm(true); setConfirm(false); updateMatch(null); void wipe().then(() => setMessage({ tone: 'info', text: 'Alle Partien, Analysen, Aufgaben und dein Lernstand sind gelöscht.' })) }}>
            {confirm ? 'Wirklich alles löschen?' : 'Alles löschen'}
          </Button>
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
        </div>
      </Disclosure>
      <Disclosure title="Auf dem iPhone installieren"><InstallSteps /></Disclosure>
      <Disclosure title="Über die App">
        <p className="text-muted">
          {APP_NAME} nutzt <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> (GPLv3), das Spielmodell <a href="https://github.com/CSSLab/maia-chess">Maia</a> (GPLv3), das Eröffnungsbuch und die Taktikaufgaben von <a href="https://database.lichess.org">Lichess</a> (CC0) und
          die Figuren „Maestro“ von sadsnake1 (<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de">CC BY-NC-SA 4.0</a>). Ohne Verbindung zu Chess.com.
        </p>
      </Disclosure>
    </Page>
  )
}

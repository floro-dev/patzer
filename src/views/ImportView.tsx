import { useRef, useState, type FormEvent } from 'react'
import { APP_NAME } from '../appName'
import { InstallHint } from '../components/InstallHint'
import { Button, Choice, Field, LinkButton, Notice, Page, Progress } from '../components/ui'
import { importPgn } from '../chess/pgn'
import { fetchRecent, type RecentGames } from '../data/chesscom'
import { addGames, library } from '../data/library'
import { settings, updateSettings, type Settings } from '../data/settings'
import { formatMoment, plural } from '../format'
import { go, href } from '../router'

/** Meldet das Ergebnis in der Partienliste und geht dorthin. */
function finish(added: number, known: number, skipped: number, newest?: RecentGames['newest']) {
  if (!added && newest) {
    library.set({ notice: { text: `Keine neuen Partien. Die neueste, die Chess.com gerade kennt, ist ${formatMoment(newest.end * 1000)} gegen ${newest.opponent} zu Ende gegangen. Frisch gespielte Partien gibt Chess.com oft erst später frei.`, offerPgn: true } })
    return go(href.games)
  }
  const parts = [added ? `${plural(added, 'neue Partie', 'neue Partien')} geladen.` : 'Alles schon da, keine neuen Partien.']
  if (added && known) parts.push(`${known} ${known === 1 ? 'war' : 'waren'} schon da.`)
  if (skipped) parts.push(`${plural(skipped, 'Partie', 'Partien')} ausgelassen (Varianten oder nicht lesbar).`)
  library.set({ notice: { text: parts.join(' ') } })
  go(href.games)
}

export function ImportForm() {
  const { usernames, importCount } = settings.use()
  const [name, setName] = useState(usernames[0] ?? '')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loading = progress !== null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const user = name.trim()
    if (!user) return setError('Gib zuerst deinen Chess.com-Namen ein.')
    setError(null)
    setProgress(0)
    try {
      const result = await fetchRecent(user, importCount, { onProgress: setProgress })
      const { added, known } = await addGames(result.games)
      updateSettings({ usernames: [user, ...usernames.filter((u) => u.toLowerCase() !== user.toLowerCase())], syncedUntil: Math.max(settings.get().syncedUntil, result.newest?.end ?? 0) })
      finish(added.length, known, result.variants + result.errors.length, result.newest)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Das hat nicht geklappt. Versuch es noch einmal.')
      setProgress(null)
    }
  }

  return (
    <form className="grid gap-6" onSubmit={submit} noValidate>
      <Field label="Dein Chess.com-Name" value={name} onChange={(e) => { setName(e.target.value); setError(null) }} error={error} disabled={loading}
        autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" enterKeyHint="go" />
      <Choice label="Wie viele Partien?" value={String(importCount)} disabled={loading} onChange={(v) => updateSettings({ importCount: Number(v) as Settings['importCount'] })}
        options={[{ value: '10', label: 'Letzte 10' }, { value: '50', label: 'Letzte 50' }, { value: '100', label: 'Letzte 100' }]} />
      <Button type="submit" variant="primary" loading={loading}>{loading ? 'Partien werden geladen' : 'Partien holen'}</Button>
      {loading && <Progress value={progress} label="Import" />}
    </form>
  )
}

/** Erster Start: nur das Nötigste. */
export function Welcome() {
  return (
    <main className="mx-auto w-full max-w-[600px] px-4 pt-[calc(env(safe-area-inset-top)+48px)] pb-[calc(env(safe-area-inset-bottom)+104px)]">
      <InstallHint />
      <h1 className="mb-2 text-display">{APP_NAME}</h1>
      <p className="mb-8 max-w-[38ch] text-muted">Verstehe deine Partien und lerne aus deinen Fehlern. Alles bleibt auf diesem Gerät.</p>
      <ImportForm />
      <LinkButton variant="quiet" href={href.pgn} className="mt-6 w-full">Stattdessen eine PGN einfügen</LinkButton>
    </main>
  )
}

export function ImportView() {
  return (
    <Page title="Partien holen" back={{ href: href.games, label: 'Partien' }}>
      <ImportForm />
      <LinkButton variant="quiet" href={href.pgn} className="mt-6 w-full">Stattdessen eine PGN einfügen</LinkButton>
    </Page>
  )
}

export function PgnView() {
  const { usernames } = settings.use()
  const [text, setText] = useState('')
  const [color, setColor] = useState<'auto' | 'w' | 'b'>('auto')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const loading = progress !== null

  const run = async (source: string) => {
    setError(null)
    setProgress(0)
    try {
      const { games, errors } = await importPgn(source, { usernames, assumeColor: color === 'auto' ? undefined : color, onProgress: (d, t) => setProgress(d / t) })
      if (!games.length) throw new Error(errors[0] ? `Keine Partie lesbar. ${errors[0]}` : 'In diesem Text steckt keine Partie. Füge eine PGN mit Zügen ein.')
      const { added, known } = await addGames(games)
      if (added.length === 1 && !errors.length) return go(href.overview(added[0].id))
      finish(added.length, known, errors.length)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
      setProgress(null)
    }
  }

  const paste = async () => {
    try {
      const clip = await navigator.clipboard.readText()
      if (!clip.trim()) return setError('Die Zwischenablage ist leer. Kopiere zuerst die PGN deiner Partie.')
      setText(clip)
      await run(clip)
    } catch {
      setError('Das Einfügen wurde nicht erlaubt. Halte den Finger auf das Textfeld und wähle „Einsetzen“.')
    }
  }

  return (
    <Page title="PGN einfügen" back={{ href: href.games, label: 'Partien' }}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); void run(text) }}>
        <div className="grid gap-3">
          <p className="text-muted">Kopiere die Partie in der Chess.com-App als PGN (über „Teilen“) und tippe dann hier.</p>
          <Button variant="primary" loading={loading} onClick={() => void paste()}>Aus der Zwischenablage laden</Button>
        </div>
        <div>
          <label htmlFor="pgn" className="mb-2 block font-semibold">Oder hier einfügen</label>
          <textarea id="pgn" value={text} onChange={(e) => setText(e.target.value)} rows={7} disabled={loading} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="1. e4 e5 2. Nf3 Nc6 …"
            className="block w-full rounded-m border border-edge bg-surface px-4 py-3 font-mono text-text transition-colors duration-100 placeholder:text-muted hover:border-text" />
        </div>
        <Choice label="Ich habe gespielt mit" value={color} onChange={setColor} disabled={loading} options={[{ value: 'auto', label: 'Automatisch' }, { value: 'w', label: 'Weiß' }, { value: 'b', label: 'Schwarz' }]} />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid gap-3">
          <Button type="submit" disabled={!text.trim() || loading}>Partie laden</Button>
          {/* Ohne accept-Filter: iOS graut .pgn-Dateien sonst aus. */}
          <input ref={file} type="file" multiple hidden onChange={async (e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length) void run((await Promise.all(files.map((f) => f.text()))).join('\n\n'))
          }} />
          <Button disabled={loading} onClick={() => file.current?.click()}>PGN-Datei wählen</Button>
        </div>
      </form>
    </Page>
  )
}

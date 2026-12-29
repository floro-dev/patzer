import { settings, updateSettings } from '../data/settings'
import { Icon } from './ui'

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function InstallSteps() {
  return (
    <p className="text-muted">
      Öffne die Seite in Safari, tippe auf Teilen <span className="inline-block translate-y-1"><Icon name="share" size={20} /></span> und dann auf „Zum Home-Bildschirm“.
      Hol deine Partien erst in der installierten App, denn sie hat einen eigenen Speicher.
    </p>
  )
}

/** Auf dem iPhone sind Safari und installierte App getrennte Speicher, deshalb erst installieren, dann importieren. */
export function InstallHint() {
  const { installHintDismissed } = settings.use()
  if (!isIos() || isInstalled() || installHintDismissed) return null
  return (
    <aside className="mb-6 rounded-m border border-edge bg-surface pb-4 pl-4">
      <header className="flex items-center justify-between">
        <h2 className="font-semibold">Zuerst installieren</h2>
        <button type="button" aria-label="Hinweis schließen" className="grid size-12 place-items-center rounded-m text-muted transition-colors duration-100 hover:text-text" onClick={() => updateSettings({ installHintDismissed: true })}><Icon name="close" size={20} /></button>
      </header>
      <div className="pr-4"><InstallSteps /></div>
    </aside>
  )
}

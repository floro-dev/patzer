import { settings, updateSettings } from '../data/settings'
import { APP_NAME } from '../appName'
import { Icon } from './ui'

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** Auf dem iPhone sind Safari und installierte App getrennte Speicher, deshalb erst installieren, dann importieren. */
export function InstallHint({ always = false }: { always?: boolean }) {
  const { installHintDismissed } = settings.use()
  if (!always && (!isIos() || isInstalled() || installHintDismissed)) return null
  return (
    <section className="mb-5 rounded-xl bg-raised p-4">
      <div className="mb-1 flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold">{APP_NAME} auf den Home-Bildschirm</h2>
        {!always && <button aria-label="Hinweis schließen" className="-mt-2 -mr-2 grid size-11 place-items-center text-muted" onClick={() => updateSettings({ installHintDismissed: true })}><Icon name="close" size={20} /></button>}
      </div>
      <p className="text-muted">
        Tippe in Safari auf Teilen <span className="inline-block translate-y-1"><Icon name="share" size={20} /></span> und dann auf „Zum Home-Bildschirm“.
        Importiere deine Partien erst in der installierten App, denn sie hat einen eigenen Speicher.
      </p>
    </section>
  )
}

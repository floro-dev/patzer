import { Fragment } from 'react'
import { formatSan } from '../chess/notation'
import { settings } from '../data/settings'

/** Einzelner Zug in der eingestellten Schreibweise. */
export function San({ san }: { san: string }) {
  const { notation } = settings.use()
  return <span className="font-mono font-semibold whitespace-nowrap">{formatSan(san, notation)}</span>
}

/** Setzt die mit ⟦…⟧ markierten Züge eines Coach-Texts in Mono und der eingestellten Notation. */
export function MoveText({ text }: { text: string }) {
  return <>{text.split(/⟦(.+?)⟧/).map((part, i) => (i % 2 ? <San key={i} san={part} /> : <Fragment key={i}>{part}</Fragment>))}</>
}

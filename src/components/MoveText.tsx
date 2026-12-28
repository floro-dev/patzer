import { Fragment } from 'react'
import { formatSan } from '../chess/notation'
import { settings } from '../data/settings'

/** Einzelner Zug in der eingestellten Schreibweise. */
export function San({ san }: { san: string }) {
  const { notation } = settings.use()
  return <>{formatSan(san, notation)}</>
}

/** Setzt die mit ⟦…⟧ markierten Züge eines Coach-Texts fett und in der eingestellten Notation. */
export function MoveText({ text }: { text: string }) {
  return (
    <>
      {text.split(/⟦(.+?)⟧/).map((part, i) =>
        i % 2 ? <b key={i} className="font-sans font-bold whitespace-nowrap"><San san={part} /></b> : <Fragment key={i}>{part}</Fragment>)}
    </>
  )
}

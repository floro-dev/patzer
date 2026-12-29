import { Chess } from 'chess.js'
import { attackersOf, attacksFrom, fileOf, isEndgame, kingSquare, material, rankOf, squareName, VALUE } from '../chess/board'
import { mateFor, winChance } from '../chess/evaluation'
import { analyzeMove, tryMove, type MaterialSwing, type MatePattern, type MoveFacts } from '../chess/motifs'
import type { OpeningInfo } from '../chess/openings'
import type { ParsedGame } from '../chess/pgn'
import type { Color, EngineLine, GameAnalysis, MoveClass, PieceType, PositionEval, Score } from '../chess/types'
import { other } from '../chess/types'
import { accusative, capitalize, count, list, mv, pieceName, Voice } from './grammar'

export interface Comment {
  headline: string
  text: string
  /** Hinweis auf den besseren Zug */
  better?: string
  /** Erkannte Motive als kurze Schlagworte */
  tags: string[]
}

export interface CoachInput {
  ply: number
  game: ParsedGame
  analysis: GameAnalysis
  opening: OpeningInfo
  me: Color | null
}

export const CLASS_LABEL: Record<MoveClass, string> = {
  brilliant: 'Brillant', great: 'Großartig', best: 'Bester Zug', excellent: 'Ausgezeichnet', good: 'Gut', book: 'Buchzug',
  inaccuracy: 'Ungenauigkeit', mistake: 'Fehler', miss: 'Verpasste Chance', blunder: 'Patzer',
}

const PATTERN: Record<MatePattern, string> = { backRank: 'Grundreihenmatt', smothered: 'ersticktes Matt', plain: 'Matt' }
const sentence = (s: string) => capitalize(s.trim().replace(/[.!]*$/, '')) + '.'

/** „einen Springer für einen Bauern“, „die Qualität“, „zwei Bauern“; null, wenn nichts Nennenswertes übrig bleibt. */
export function materialPhrase(swing: MaterialSwing): string | null {
  const gain = swing.net >= 0 ? swing.won : swing.lost
  const cost = swing.net >= 0 ? swing.lost : swing.won
  if (Math.abs(swing.net) < 1 || !gain.length) return null
  const minor = (t: PieceType) => t === 'n' || t === 'b'
  if (gain.length === 1 && cost.length === 1 && gain[0] === 'r' && minor(cost[0])) return 'die Qualität'
  if (gain.length === 2 && cost.length === 1 && cost[0] === 'r' && gain.every(minor)) return 'zwei Leichtfiguren für einen Turm'
  const group = (pieces: PieceType[]) =>
    list([...new Set(pieces)].map((t) => (t === 'q' ? 'die Dame' : count(t, pieces.filter((x) => x === t).length, 'akk'))))
  return cost.length ? `${group(gain)} für ${group(cost)}` : group(gain)
}

interface Idea {
  /** Nebensatz-taugliche Hauptaussage, Subjekt ist der Zug: „gabelt …“ */
  text: string
  tag: string
  /** Der Satz steht für sich, kein „und gewinnt …“ anhängen */
  complete?: boolean
}

/** Taktische Ideen eines Zugs in absteigender Wichtigkeit. Subjekt aller Sätze ist der Zug selbst. */
function tacticalIdeas(f: MoveFacts, v: Voice, recapture = false): Idea[] {
  const enemy = other(f.color)
  const ideas: Idea[] = []
  const add = (tag: string, text: string) => ideas.push({ tag, text })
  const pattern = f.finalPattern ?? 'plain'

  if (f.mate) return [{ tag: PATTERN[f.mate], text: f.mate === 'plain' ? 'setzt matt' : `setzt matt, ein ${f.mate === 'backRank' ? 'klassisches Grundreihenmatt' : 'ersticktes Matt'}` }]
  if (f.mateIn) add(PATTERN[pattern], `erzwingt ${pattern === 'plain' ? 'Matt' : PATTERN[pattern]} in ${f.mateIn} Zügen`)
  if (f.fork) {
    const targets = f.fork.targets.map((t) => v.piece(t.type, enemy, 'akk', t.type === 'k' ? undefined : t.square))
    add('Gabel', `gabelt ${list(targets)}`)
  }
  const d = f.discovered
  if (f.doubleCheck) add('Doppelschach', 'gibt Doppelschach')
  else if (d?.targetType === 'k') add('Abzugsschach', `gibt Abzugsschach durch ${v.own(d.sliderType, f.color, 'akk', d.slider)}`)
  else if (d) add('Abzugsangriff', `greift per Abzug mit ${v.own(d.sliderType, f.color, 'dat', d.slider)} ${v.piece(d.targetType, enemy, 'akk', d.target)} an`)
  if (f.skewer)
    add('Spieß', `greift mit einem Spieß ${v.piece(f.skewer.front.type, enemy, 'akk')} und dahinter ${v.piece(f.skewer.back.type, enemy, 'akk', f.skewer.back.square)} an`)
  if (f.trapped) add('Gefangene Figur', `nimmt ${v.piece(f.trapped.type, enemy, 'dat', f.trapped.square)} das letzte Fluchtfeld`)
  if (f.captured && !f.promotion) {
    if (recapture) add('Rückschlag', 'schlägt zurück')
    else if (f.capturedForFree && f.material.net >= 1) add('Materialgewinn', `schlägt ${v.piece(f.captured, enemy, 'akk', f.to)} ohne Gegenleistung`)
    else if (f.traded && f.material.net >= 1 && VALUE[f.captured] - VALUE[f.piece] >= 2)
      add('Materialgewinn', `gewinnt ${v.piece(f.captured, enemy, 'akk', f.to)} für ${count(f.piece, 1, 'akk')}`)
  }
  if (f.promotion) add('Umwandlung', `verwandelt den Bauern in ${count(f.promotion, 1, 'akk')}`)
  if (f.pin)
    add('Fesselung', `fesselt ${v.piece(f.pin.pinnedType, enemy, 'akk', f.pin.pinned)} an ${v.piece(f.pin.behindType, enemy, 'akk')}`)
  if (f.mateThreat)
    add(f.mateThreat.pattern === 'plain' ? 'Mattdrohung' : `Drohung ${PATTERN[f.mateThreat.pattern]}`,
      `droht ${f.mateThreat.pattern === 'plain' ? 'Matt' : PATTERN[f.mateThreat.pattern]} mit ${mv(f.mateThreat.san)}`)
  if (f.attacks && f.attacks.type !== 'p' && f.alsoHanging && !f.fork)
    ideas.push({
      tag: 'Zwei Drohungen', complete: true,
      text: `greift ${v.piece(f.attacks.type, enemy, 'akk', f.attacks.square)} an, während auch ${v.piece(f.alsoHanging.type, enemy, 'nom', f.alsoHanging.square)} hängt`,
    })
  else if (f.attacks && f.attacks.type !== 'p' && !f.fork && !f.discovered && !f.trapped && !f.skewer && !recapture)
    add('Angriff', `greift ${v.piece(f.attacks.type, enemy, 'akk', f.attacks.square)} an`)
  return ideas
}

const START: Record<Color, Partial<Record<PieceType, string[]>>> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
  b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
}

/** Positionelle Begründungen, wenn keine Taktik im Spiel ist. */
function positionalIdeas(f: MoveFacts, v: Voice, ply: number, recapture = false): Idea[] {
  const ideas: Idea[] = []
  const add = (tag: string, text: string) => ideas.push({ tag, text })
  const opening = ply < 24
  const to = squareName(f.to)
  if (f.castles) add('Rochade', `bringt ${v.own('k', f.color, 'akk')} in Sicherheit`)
  const rescued = f.captured ? undefined : f.rescued
  if (rescued)
    add('Rettung', `bringt ${v.own(rescued.type, f.color, 'akk', undefined, 'angegriffen')} in Sicherheit`)
  if (opening && !rescued && START[f.color][f.piece]?.includes(squareName(f.from))) add('Entwicklung', `entwickelt ${v.own(f.piece, f.color, 'akk')}`)
  if (opening && f.piece === 'p' && !f.captured && ['d4', 'e4', 'd5', 'e5'].includes(to)) add('Zentrum', 'kämpft um das Zentrum')
  else if (opening && f.piece === 'p' && !f.captured && ['c4', 'c5', 'f4', 'f5'].includes(to)) add('Zentrum', 'nimmt Einfluss auf das Zentrum')
  if (isEndgame(f.boardAfter)) {
    if (f.piece === 'k' && rankOf(f.to) >= 2 && rankOf(f.to) <= 5) add('Aktiver König', 'aktiviert den König, im Endspiel eine starke Figur')
    if (f.piece === 'p' && isPassed(f)) add('Freibauer', 'bringt den Freibauern voran')
  }
  if (f.piece === 'r') {
    const own = f.boardAfter.some((p, s) => p?.type === 'p' && p.color === f.color && fileOf(s) === fileOf(f.to))
    if (!own && fileOf(f.from) !== fileOf(f.to)) add('Offene Linie', 'stellt den Turm auf eine Linie ohne eigene Bauern')
  }
  if (f.traded && !recapture && f.material.net === 0) add('Abtausch', 'leitet einen Abtausch ein')
  return ideas
}

function isPassed(f: MoveFacts): boolean {
  const forward = f.color === 'w' ? 1 : -1
  return !f.boardAfter.some((p, s) => p?.type === 'p' && p.color !== f.color && Math.abs(fileOf(s) - fileOf(f.to)) <= 1 && (rankOf(s) - rankOf(f.to)) * forward > 0)
}

/** Typische Eröffnungssünden als Erklärung für einen schwachen Zug ohne taktische Widerlegung. */
function openingIssue(f: MoveFacts, input: CoachInput, v: Voice): Idea | null {
  const { ply, game } = input
  if (ply >= 24) return null
  const own = game.moves.slice(0, ply).filter((m) => m.color === f.color)
  const undeveloped = Object.entries(START[f.color]).flatMap(([t, squares]) =>
    squares.filter((s) => f.boardAfter[(Number(s[1]) - 1) * 8 + s.charCodeAt(0) - 97]?.type === t)).length
  if (f.piece === 'k' && !f.castles && /[KQkq]/.test(castlingOf(game.fens[ply], f.color)))
    return { tag: 'Rochaderecht', text: `${capitalize(v.says(f.color, 'verlierst', 'verliert'))} damit das Recht zu rochieren` }
  if (f.piece === 'q' && undeveloped >= 3 && !f.captured)
    return { tag: 'Frühe Dame', text: 'Die Dame ist sehr früh unterwegs und kann mit Tempo angegriffen werden, erst sollten die Leichtfiguren heraus' }
  const previous = own.at(-1)
  if ((f.piece === 'n' || f.piece === 'b') && previous?.uci.slice(2, 4) === squareName(f.from) && undeveloped >= 2)
    return { tag: 'Tempoverlust', text: `Derselbe ${pieceName(f.piece)} zieht zweimal hintereinander, während andere Figuren noch auf der Grundreihe stehen` }
  if (f.piece === 'p' && [0, 1, 6, 7].includes(fileOf(f.to)) && undeveloped >= 3)
    return { tag: 'Randbauer', text: 'Ein Bauernzug am Rand hilft weder dem Zentrum noch der Entwicklung' }
  return null
}

const castlingOf = (fen: string, c: Color) => fen.split(' ')[2].replace(c === 'w' ? /[^KQ]/g : /[^kq]/g, '')

/**
 * Tauscht der Gegner eine Leichtfigur so, dass ein Bauer zurückschlägt und dahinter oder davor
 * schon einer steht? Dann bleibt trotz gleichem Material ein bleibender Schaden.
 */
function doubledPawns(fen: string, after: PositionEval, me: Color, v: Voice): { text: string; tag: string } | null {
  const [first] = after.lines
  for (const line of after.lines) {
    // Auch die zweitbeste Antwort zählt, wenn sie praktisch genauso stark ist.
    if (line.cp === undefined || first.cp === undefined || Math.abs(line.cp - first.cp) > 30) continue
    const [take, back] = line.pv
    if (!take || !back || take.slice(2, 4) !== back.slice(2, 4)) continue
    const chess = new Chess(fen)
    const files = () => chess.board().flat().filter((p) => p?.type === 'p' && p.color === me && p.square[0] === back[2]).length
    const before = files()
    const x = tryMove(chess, take)
    if (!x?.captured || !'nb'.includes(x.captured) || !'nb'.includes(x.piece)) continue
    const y = tryMove(chess, back)
    if (y?.piece !== 'p' || before < 1 || files() <= before) continue
    return { tag: 'Doppelbauern', text: `Nach ${mv(x.san)} ${mv(y.san)} ${v.verb(me, 'hast du', `hat ${v.who(me)}`)} Doppelbauern auf der ${back[2]}-Linie, die sich nicht gegenseitig decken können` }
  }
  return null
}

/** Warum ist der Zug schlecht? Untersucht die beste Antwort des Gegners. */
function refutation(f: MoveFacts, reply: MoveFacts | null, before: Score, after: Score, v: Voice, structure: () => { text: string; tag: string } | null): { text: string; tag: string } | null {
  const me = f.color
  const foe = other(me)
  const foeMate = mateFor(after, foe)
  if (reply && foeMate) {
    const pattern = reply.finalPattern ?? 'plain'
    const name = pattern === 'plain' ? 'Matt' : PATTERN[pattern]
    const doomed = mateFor(before, foe) !== undefined ? '. Aufzuhalten war das Matt nicht mehr, nur hinauszuzögern' : ''
    if (reply.mate) return { tag: name, text: `Das erlaubt ${name} im nächsten Zug mit ${mv(reply.san)}${doomed}` }
    return { tag: name, text: `Das erlaubt ${name} in ${foeMate} Zügen, beginnend mit ${mv(reply.san)}${doomed}` }
  }
  if (!reply) return null
  // Saldo ab der Stellung vor dem eigenen Zug: Ein normaler Abtausch zählt nicht als Verlust.
  const loss = f.material.net <= -1 ? materialPhrase(f.material) : null

  // Schlägt der Gegner sofort etwas Hängendes?
  if (reply.captured && reply.captured !== 'p' && loss) {
    const type = reply.captured
    const own = v.piece(type, me, 'nom', reply.to)
    const ownAkk = v.own(type, me, 'akk', reply.to)
    const wins = f.material.lost.length === 1 && f.material.lost[0] === type && !f.material.won.length ? accusative(type) : loss
    const hung = f.hanging.find((h) => h.square === reply.to)
    if (hung || reply.capturedForFree) {
      if (reply.to === f.to && f.captured)
        return { tag: 'Figur eingestellt', text: `${mv(f.san)} gibt ${v.own(type, me, 'akk')} für ${count(f.captured, 1, 'akk')} her, denn ${mv(reply.san)} schlägt einfach zurück` }
      if (reply.to === f.to)
        return { tag: 'Figur eingestellt', text: `${mv(f.san)} stellt ${ownAkk} ein: ${mv(reply.san)} schlägt ${accusative(type)}, ${hung?.defended ? 'und der Abtausch geht schlecht aus' : 'ohne dass etwas zurückkommt'}` }
      const wasHanging = f.hangingBefore.some((h) => h.square === reply.to)
      const state = hung?.defended ? 'nicht ausreichend gedeckt' : 'ungedeckt'
      if (wasHanging) return { tag: 'Drohung übersehen', text: `${capitalize(own)} war schon angegriffen und ${state}, ${mv(f.san)} ändert daran nichts. ${mv(reply.san)} gewinnt ${wins}` }
      if (reply.to !== f.to) return { tag: 'Deckung aufgegeben', text: `${capitalize(own)} ist danach ${state}, und ${mv(reply.san)} gewinnt ${wins}` }
    }
  }
  const takesBack = !!f.captured && reply.to === f.to
  const idea = tacticalIdeas(reply, v, takesBack).find((i) => i.tag !== 'Rückschlag')
  if (idea && (loss || idea.tag !== 'Angriff')) {
    if (idea.complete) return { tag: idea.tag, text: `Das lässt ${mv(reply.san)} zu: Der Zug ${idea.text}. Beide Figuren lassen sich nicht mehr retten` }
    const cost = loss && idea.tag !== 'Materialgewinn' ? ` und gewinnt ${loss}` : ''
    return { tag: idea.tag === 'Materialgewinn' ? 'Materialverlust' : idea.tag, text: `Das lässt ${mv(reply.san)} zu: Der Zug ${idea.text}${cost}` }
  }
  if (loss) return { tag: 'Materialverlust', text: `Nach ${mv(reply.san)} ${v.verb(me, 'verlierst du', `verliert ${v.who(me)}`)} in der besten Fortsetzung ${loss}` }
  const damage = structure()
  if (damage) return damage
  if (takesBack) return { tag: 'Ungünstiger Abtausch', text: `Dieser Abtausch nützt vor allem ${v.who(foe, 'dat')}` }

  const from = winChance(before, me)
  const to = winChance(after, me)
  if (from >= 65 && to < 60) return { tag: 'Vorteil verspielt', text: `Damit ${v.verb(me, 'verspielst', 'verspielt')} ${v.who(me)} den Vorteil weitgehend, die beste Antwort ist ${mv(reply.san)}` }
  if (from >= 40 && to < 35) return { tag: 'Initiative abgegeben', text: `Danach ${v.verb(foe, 'übernimmst', 'übernimmt')} ${v.who(foe)} mit ${mv(reply.san)} das Kommando` }
  return null
}

/** Der Gegner hat gerade geschlagen, und der beste Zug wäre das Zurückschlagen gewesen. */
function missedRecapture({ game, analysis, ply }: CoachInput, f: MoveFacts, v: Voice): { text: string; tag: string } | null {
  const previous = game.moves[ply - 1]
  const best = analysis.evals[ply].lines[0]?.pv[0]
  const square = previous?.uci.slice(2, 4)
  if (!previous?.san.includes('x') || best?.slice(2, 4) !== square || squareName(f.to) === square) return null
  const left = f.boardBefore.findIndex((_, i) => squareName(i) === square)
  const type = f.boardBefore[left]!.type
  return {
    tag: 'Zurückschlagen versäumt',
    text: `${capitalize(v.says(f.color, 'musstest', 'musste'))} zurückschlagen, so kommt ${v.piece(type, previous.color, 'nom', left)} ungestraft davon`,
  }
}

/** Beschreibt die Stärke einer Engine-Variante als ganzen Satz. */
export function describeLine(fen: string, line: EngineLine | undefined, me: Color | null): { san: string; text: string; tag?: string } | null {
  if (!line?.pv.length) return null
  const v = new Voice(me)
  const f = analyzeMove(fen, line.pv[0], line.pv.slice(1))
  if (!f) return null
  const mate = mateFor(line, f.color)
  const gain = f.material.net >= 1 ? materialPhrase(f.material) : null
  const [idea] = tacticalIdeas(f, v)
  // Wer gerade Material zurückliegt und es nur ausgleicht, gewinnt nichts, er holt es zurück.
  const behind = material(f.boardBefore, f.color) - material(f.boardBefore, other(f.color))
  const gains = behind < 0 && behind + f.material.net <= 0 ? `holt ${gain} zurück` : `gewinnt ${gain}`
  let text: string
  if (mateFor(line, other(f.color))) text = `${mv(f.san)} zögert das Matt am längsten hinaus`
  else if (f.mate) text = `${mv(f.san)} ${idea.text}`
  else if (mate) {
    const pattern = f.finalPattern ?? 'plain'
    text = `${mv(f.san)} führt in ${mate} Zügen zum ${pattern === 'plain' ? 'Matt' : PATTERN[pattern]}`
    if (idea && idea.tag !== PATTERN[pattern]) text += `, der Zug ${idea.text}`
  } else if (idea) {
    text = `${mv(f.san)} ${idea.text}`
    if (gain && !idea.complete && idea.tag !== 'Materialgewinn') text += ` und ${gains}`
  } else if (gain) text = `${mv(f.san)} ${gains}`
  else {
    const [quiet] = positionalIdeas(f, v, Number(fen.split(' ')[5]) * 2)
    text = quiet ? `${mv(f.san)} ${quiet.text}` : `${mv(f.san)} hält die Stellung am besten zusammen`
  }
  const tag = mate ? PATTERN[f.finalPattern ?? 'plain'] : (idea?.tag ?? (gain ? 'Materialgewinn' : undefined))
  return { san: f.san, text: sentence(text), tag }
}

function standing(score: Score, v: Voice): string {
  if (score.over || score.mate !== undefined) return ''
  const cp = score.cp ?? 0
  const side: Color = cp >= 0 ? 'w' : 'b'
  const size = Math.abs(cp)
  if (size < 40) return 'Die Stellung ist ausgeglichen'
  return `${capitalize(v.says(side, 'stehst', 'steht'))} ${strength(size)}`
}
const strength = (size: number) => (size < 120 ? 'etwas besser' : size < 300 ? 'klar besser' : 'auf Gewinn')

/** Warum kommt der König nicht mehr heraus? */
function mateReasons(f: MoveFacts, v: Voice): string[] {
  const loser = other(f.color)
  const king = kingSquare(f.boardAfter, loser)
  const start = `${capitalize(v.piece('k', loser, 'nom'))} steht im Schach`
  if (f.mate === 'smothered') return [`${start}, und die eigenen Figuren versperren ihm jedes Feld: ein ersticktes Matt`]
  const reasons = [f.mate === 'backRank' ? `${start}, und die eigenen Figuren versperren ihm den Weg nach vorn: ein klassisches Grundreihenmatt` : `${start} und hat kein Fluchtfeld mehr`]
  // Steht die Figur direkt neben dem König, ist die Frage: Warum schlägt er sie nicht?
  const beside = attackersOf(f.boardAfter, king, f.color).find((s) => attacksFrom(f.boardAfter, king).includes(s))
  if (beside === undefined) return reasons
  const guard = attackersOf(f.boardAfter, beside, f.color).sort((a, b) => VALUE[f.boardAfter[a]!.type] - VALUE[f.boardAfter[b]!.type])[0]
  const type = f.boardAfter[beside]!.type
  if (guard !== undefined)
    reasons.push(`${capitalize(v.piece(f.boardAfter[guard]!.type, f.color, 'nom', guard))} deckt ${NAME[type]}, deshalb kann der König ${accusative(type)} nicht schlagen`)
  return reasons
}
const NAME: Record<PieceType, string> = { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' }

/** Erklärt den Halbzug `ply` der Partie. */
export function explainMove(input: CoachInput): Comment {
  const { ply, game, analysis, opening, me } = input
  const v = new Voice(me)
  const cls = analysis.classes[ply]
  const before = analysis.evals[ply]
  const after = analysis.evals[ply + 1]
  const fen = game.fens[ply]
  const move = game.moves[ply]
  const mover = move.color
  const replyLine = after.lines[0]
  const facts = analyzeMove(fen, move.uci, replyLine?.pv ?? [])!
  const headline = `${mv(move.san)} ${HEADLINE[cls]}`
  const tags = new Set<string>()
  const say = (idea: Idea | null | undefined) => {
    if (idea && idea.tag !== 'Rückschlag') tags.add(idea.tag)
    return idea?.text
  }
  const join = (...parts: (string | undefined | null | false)[]) => parts.filter(Boolean).map((p) => sentence(p as string)).join(' ')

  if (facts.mate) return { headline: `${mv(move.san)} ist Schachmatt`, text: join(...mateReasons(facts, v)), tags: [PATTERN[facts.mate]] }

  if (cls === 'book') {
    tags.add('Eröffnung')
    const name = opening.trail[ply + 1]
    const [idea] = positionalIdeas(facts, v, ply)
    const last = ply === opening.bookPlies - 1
    return {
      headline,
      text: join(
        idea ? `Bekannte Theorie: ${mv(move.san)} ${idea.text}` : 'Bekannte Theorie, dieser Zug wurde schon oft gespielt',
        name && `Das ist jetzt: ${name}`,
        last && 'Mit dem nächsten Zug verlässt die Partie das Buch',
      ),
      tags: [...tags],
    }
  }

  const bad = cls === 'inaccuracy' || cls === 'mistake' || cls === 'blunder' || cls === 'miss'
  const forced = new Chess(fen).moves().length === 1
  if (forced)
    return { headline, text: join('Der einzige legale Zug', standing(after, v)), tags: [] }

  if (!bad) {
    const lostIn = mateFor(after, other(mover))
    if (lostIn) return { headline, text: join(`Das Matt ist nicht mehr zu verhindern, ${mv(move.san)} hält am längsten durch`), tags: [] }
    const recapture = !!facts.captured && !!game.moves[ply - 1]?.san.includes('x') && game.moves[ply - 1].uci.slice(2, 4) === move.uci.slice(2, 4)
    const tactics = tacticalIdeas(facts, v, recapture)
    const quiet = positionalIdeas(facts, v, ply, recapture)
    const reasons = tactics[0]?.complete ? tactics.slice(0, 1) : [...tactics, ...quiet].filter((r) => !r.complete).slice(0, 2)
    const main = reasons.length ? `${mv(move.san)} ${list(reasons.map((r) => say(r)!))}` : null
    const gain = facts.material.net >= 1 && !facts.captured ? materialPhrase(facts.material) : null

    if (cls === 'brilliant') {
      tags.add('Opfer')
      const offered = facts.hanging.find((h) => h.type !== 'p')
      return {
        headline,
        text: join(
          offered && `${capitalize(v.says(mover, 'bietest', 'bietet'))} ${v.own(offered.type, mover, 'akk', offered.square)} als Opfer an, und es funktioniert`,
          main, standing(after, v)),
        tags: [...tags],
      }
    }
    if (cls === 'great') {
      return {
        headline,
        text: join(
          `Der einzige Zug, der ${winChance(before, mover) >= 60 ? 'den Vorteil festhält' : 'die Stellung zusammenhält'}, alles andere ist deutlich schwächer`,
          main, gain && `In der besten Fortsetzung gewinnt das ${gain}`),
        tags: [...tags],
      }
    }
    const missedMate = mateFor(before, mover)
    const slower = missedMate && !mateFor(after, mover)
    const best = cls === 'best' || !before.lines[0] ? null : describeLine(fen, before.lines[0], me)
    return {
      headline,
      text: join(
        main ?? (facts.captured ? `${mv(move.san)} schlägt ${v.piece(facts.captured, other(mover), 'akk', facts.to)}` : cls === 'best' ? 'Genau der Zug, den auch Stockfish spielt' : 'Ein solider Zug, der kaum etwas verschenkt'),
        gain && `In der besten Fortsetzung gewinnt das ${gain}`,
        slower ? `Allerdings war hier Matt in ${missedMate} möglich` : standing(after, v)),
      better: best && (cls === 'good' || slower) ? `Noch genauer: ${best.text}` : undefined,
      tags: [...tags],
    }
  }

  // Schwache Züge: Widerlegung, dann die bessere Alternative.
  const best = describeLine(fen, before.lines[0], me)
  const reply = replyLine ? analyzeMove(game.fens[ply + 1], replyLine.pv[0], replyLine.pv.slice(1)) : null
  const missedMate = mateFor(before, mover)
  const parts: (string | undefined | null | false)[] = []
  if (after.over === 'draw') parts.push('Damit endet die Partie remis, obwohl mehr drin war')
  if (missedMate && !mateFor(after, mover)) {
    tags.add('Verpasstes Matt')
    parts.push(`Hier war Matt in ${missedMate} ${missedMate === 1 ? 'Zug' : 'Zügen'} möglich`)
  } else if (cls === 'miss') {
    tags.add('Verpasste Taktik')
    parts.push(`${capitalize(v.who(other(mover)))} ${v.verb(other(mover), 'hattest', 'hatte')} gerade einen Fehler gemacht, aber ${v.says(mover, 'lässt', 'lässt')} die Chance liegen`)
  }
  const why = missedRecapture(input, facts, v) ?? refutation(facts, reply, before, after, v, () => doubledPawns(game.fens[ply + 1], after, mover, v))
  if (why && !(cls === 'miss' && why.tag === 'Vorteil verspielt')) parts.push(say(why))
  else if (!parts.length) parts.push(say(openingIssue(facts, input, v)) ?? drift(before, after, mover, v))
  if (best?.tag && !missedMate && (cls === 'mistake' || cls === 'blunder') && VALUE_TAGS.has(best.tag)) tags.add('Verpasste Taktik')
  return {
    headline,
    text: join(...parts),
    better: best ? `Besser war: ${best.text}` : undefined,
    tags: [...tags],
  }
}

/** Kein greifbares Motiv: Der Zug verschlechtert nur die Bewertung. */
function drift(before: Score, after: Score, mover: Color, v: Voice): string {
  const from = winChance(before, mover)
  const what = from >= 60 ? `Damit ${v.verb(mover, 'gibst', 'gibt')} ${v.who(mover)} einen Teil des Vorteils ab`
    : from >= 40 ? `Das überlässt ${v.who(other(mover), 'dat')} die Initiative`
      : `Damit wird es für ${v.who(mover, 'akk')} noch schwieriger`
  const cp = (after.cp ?? 0) * (mover === 'w' ? 1 : -1)
  if (from >= 60 && after.mate === undefined && !after.over && cp >= 40) return `${what}, ${v.verb(mover, 'stehst', 'steht')} aber weiter ${strength(cp)}`
  const now = standing(after, v)
  return now ? `${what}. ${now}` : what
}

const VALUE_TAGS = new Set(['Gabel', 'Spieß', 'Abzugsangriff', 'Abzugsschach', 'Doppelschach', 'Gefangene Figur', 'Materialgewinn'])

const HEADLINE: Record<MoveClass, string> = {
  brilliant: 'ist brillant', great: 'ist ein großartiger Zug', best: 'ist der beste Zug', excellent: 'ist ausgezeichnet', good: 'ist ein guter Zug',
  book: 'ist ein Buchzug', inaccuracy: 'ist ungenau', mistake: 'ist ein Fehler', miss: 'ist eine verpasste Chance', blunder: 'ist ein Patzer',
}

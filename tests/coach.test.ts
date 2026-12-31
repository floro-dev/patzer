import { afterAll, describe, expect, it } from 'vitest'
import { findOpening } from '../src/chess/openings'
import { parseGame } from '../src/chess/pgn'
import type { Color } from '../src/chess/types'
import { describeLine, explainMove, type Comment } from '../src/coach/coach'
import { Voice } from '../src/coach/grammar'
import { analyzeGame } from '../src/engine/analyzeGame'
import { nodeEngine } from './nodeEngine'

describe('Grammatik', () => {
  it('beugt Artikel, Besitz und Figuren richtig', () => {
    const v = new Voice('w')
    expect(v.piece('n', 'w', 'akk', 36)).toBe('deinen Springer auf e5')
    expect(v.piece('q', 'w', 'dat')).toBe('deiner Dame')
    expect(v.piece('p', 'b', 'dat')).toBe('dem gegnerischen Bauern')
    expect(v.piece('q', 'b', 'nom')).toBe('die gegnerische Dame')
    expect(new Voice(null).piece('r', 'b', 'akk')).toBe('den schwarzen Turm')
    expect(new Voice(null).piece('q', 'w', 'dat')).toBe('der weißen Dame')
  })
})

describe('Varianten beschreiben', () => {
  it('unterscheidet Zurückholen von Gewinnen', () => {
    // Angenommenes Damengambit: Weiß liegt einen Bauern zurück und holt ihn nur wieder.
    const back = describeLine('rnbqkbnr/ppp1pppp/8/8/2pP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3', { cp: 30, pv: ['e2e3', 'g8f6', 'f1c4', 'e7e6'] }, 'w')!
    expect(back.text).toBe('⟦e3⟧ holt einen Bauern zurück.')
    const win = describeLine('4k3/8/8/p7/8/8/8/3QK3 w - - 0 1', { cp: 900, pv: ['d1a4', 'e8e7', 'a4a5', 'e7e6'] }, 'w')!
    expect(win.text).toMatch(/gewinnt einen Bauern/)
  })
})

describe('Coach auf echten Partien', () => {
  const engine = nodeEngine()
  afterAll(() => engine.dispose())

  async function comment(pgn: string, ply: number, me: Color | null): Promise<Comment & { cls: string }> {
    const game = parseGame(pgn)
    const analysis = await analyzeGame([engine], 'g', game, { depth: 12 })
    const opening = await findOpening(game.fens)
    return { ...explainMove({ ply, game, analysis, opening, me }), cls: analysis.classes[ply] }
  }
  const all = (c: Comment) => `${c.headline} ${c.text} ${c.better ?? ''}`

  describe('Fehler ohne Materialgewinn (Sa3)', () => {
    const KNIGHT_A3 = '1. d4 d5 2. e3 e5 3. f3 Nf6 4. g3 Nc6 5. c3 Bf5 6. Na3 *'
    /** Bewertung und beste Antwort fest vorgeben, damit der Text nicht von der Rechentiefe abhängt */
    async function fixed(me: Color | null, reply: string[], before = -154, after = -267) {
      const game = parseGame(KNIGHT_A3)
      const analysis = await analyzeGame([engine], 'g', game, { depth: 6 })
      analysis.classes[10] = 'mistake'
      analysis.evals[10] = { ...analysis.evals[10], cp: before, lines: [{ cp: before, pv: ['g1h3', 'f8d6'] }] }
      analysis.evals[11] = { ...analysis.evals[11], cp: after, lines: [{ cp: after, pv: reply }] }
      return explainMove({ ply: 10, game, analysis, opening: await findOpening(game.fens), me })
    }
    it('nennt den Schaden an der Bauernstellung', async () => {
      const line = ['f8a3', 'b2a3', 'h7h5']
      expect((await fixed('b', line)).text).toBe('Nach ⟦Bxa3⟧ ⟦bxa3⟧ hat dein Gegner Doppelbauern auf der a-Linie, die sich nicht gegenseitig decken können.')
      expect((await fixed('w', line)).text).toMatch(/hast du Doppelbauern auf der a-Linie/)
      expect((await fixed('b', ['f8a3', 'd1a4', 'a3b2'])).text).not.toMatch(/Doppelbauern/)
    })
    it('sagt, wer Vorteil abgibt und trotzdem besser steht', async () => {
      const line = ['h7h5', 'd4e5', 'c6e5']
      expect((await fixed('b', line, 420, 200)).text).toBe('Damit gibt dein Gegner einen Teil des Vorteils ab, steht aber weiter klar besser.')
      expect((await fixed('w', line, 420, 200)).text).toBe('Damit gibst du einen Teil des Vorteils ab, stehst aber weiter klar besser.')
    })
    it('sagt, für wen es schwieriger wird', async () => {
      const line = ['h7h5', 'd4e5', 'c6e5']
      expect((await fixed('b', line)).text).toBe('Damit wird es für deinen Gegner noch schwieriger. Du stehst klar besser.')
      expect((await fixed('w', line)).text).toBe('Damit wird es für dich noch schwieriger. Dein Gegner steht klar besser.')
      expect((await fixed(null, line)).text).toMatch(/^Damit wird es für Weiß noch schwieriger/)
    })
  })
  describe('Schachmatt', () => {
    const QF7 = '1. e4 e5 2. Nf3 d6 3. Bc4 f5 4. d3 fxe4 5. dxe4 Ne7 6. Nc3 Bg4 7. h3 Bxf3 8. Qxf3 c6 9. Be6 d5 10. Qf7# 1-0'
    it('erklärt, warum der König nicht mehr herauskommt', async () => {
      const mine = await comment(QF7, 18, 'w')
      expect(mine.headline).toBe('⟦Qf7#⟧ ist Schachmatt')
      expect(mine.text).toBe('Der gegnerische König steht im Schach und hat kein Fluchtfeld mehr. Dein Läufer auf e6 deckt die Dame, deshalb kann der König sie nicht schlagen.')
      const theirs = await comment(QF7, 18, 'b')
      expect(theirs.text).toBe('Dein König steht im Schach und hat kein Fluchtfeld mehr. Der gegnerische Läufer auf e6 deckt die Dame, deshalb kann der König sie nicht schlagen.')
    })
    it('nennt das Muster, wenn es eins gibt', async () => {
      const smothered = await comment('1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7 5. Qe2 Ngf6 6. Nd6# 1-0', 10, 'w')
      expect(smothered.headline).toBe('⟦Nd6#⟧ ist Schachmatt')
      expect(smothered.text).toMatch(/^Der gegnerische König steht im Schach/)
      const fool = await comment('1. f3 e5 2. g4 Qh4# 0-1', 3, 'w')
      expect(fool.text).toBe('Dein König steht im Schach und hat kein Fluchtfeld mehr.')
    })
  })
  it('erlaubtes Matt wird benannt', async () => {
    const c = await comment('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0', 5, 'b')
    expect(c.cls).toBe('blunder')
    expect(all(c)).toContain('⟦Qxf7#⟧')
    expect(all(c)).toMatch(/Matt/)
  })
  it('versäumtes Zurückschlagen', async () => {
    const c = await comment('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Be7 5. O-O O-O 6. Nc3 d6 7. h3 Nd4 8. Nxd4 exd4 9. Nd5 Nxd5 10. Qh5 Nf6 *', 18, 'w')
    expect(c.cls).toBe('blunder')
    expect(c.text).toMatch(/zurückschlagen/)
    expect(c.text).toMatch(/Springer auf d5/)
  })
  it('eingestellte Dame', async () => {
    const c = await comment('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 5. Ng5 O-O 6. Qh5 Nxh5 *', 10, 'w')
    expect(c.cls).toBe('blunder')
    expect(c.text).toMatch(/deine Dame auf h5/)
    expect(c.tags).toContain('Figur eingestellt')
  })
  it('Dame für einen Bauern', async () => {
    const c = await comment('1. e4 e5 2. Qh5 Nc6 3. Qxf7+ Kxf7 *', 4, 'w')
    expect(c.text).toMatch(/deine Dame für einen Bauern/)
  })
  it('Springergabel wird als Gabel erklärt', async () => {
    // Schwarz übersieht Sc7+ mit Gabel auf König und Turm.
    const c = await comment('[FEN "r1b1k2r/pp2bppp/2n1pn2/3p4/3P4/2N2N2/PP2PPPP/R1B1KB1R w KQkq - 0 1"]\n[SetUp "1"]\n\n1. Nb5 h6 2. Nc7+ Kd8 3. Nxa8 *', 1, 'b')
    expect(['blunder', 'mistake']).toContain(c.cls)
    expect(c.tags).toContain('Gabel')
    expect(c.text).toMatch(/gabelt/)
    expect(all(c)).toMatch(/deinen König und deinen Turm auf a8/)
  })
  it('verpasstes Grundreihenmatt', async () => {
    const c = await comment('[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"]\n[SetUp "1"]\n\n1. h3 h6 *', 0, 'w')
    expect(all(c)).toMatch(/Grundreihenmatt/)
    expect(all(c)).toContain('⟦Rd8#⟧')
  })
  it('Rückschlag und gleichwertiger Abtausch gelten nicht als Materialgewinn', async () => {
    const pgn = '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 *'
    const trade = await comment(pgn, 7, 'w')
    expect(trade.text).not.toMatch(/her,|eingestellt/)
    const recapture = await comment(pgn, 8, 'w')
    expect(recapture.text).toMatch(/schlägt zurück/)
    expect(recapture.tags).not.toContain('Materialgewinn')
  })
  it('Skandinavisch, 3. Lb5+: zwei hängende Figuren statt falscher Zuschreibung', async () => {
    const c = await comment('1. e4 d5 2. Nc3 d4 3. Bb5+ c6 4. Bc4 dxc3 *', 4, 'b')
    expect(c.cls).toBe('blunder')
    expect(c.text).toMatch(/Läufer auf b5/)
    expect(c.text).toMatch(/Springer auf c3/)
    expect(c.text).not.toMatch(/greift den gegnerischen Springer auf c3 an/)
  })
  it('verlorene Stellung: Dxb7 lässt sofort Matt zu und wird nicht gelobt', async () => {
    const c = await comment('[FEN "r3kbnr/pp3ppp/2n5/1Q2p3/8/2PP1b2/PP3P1q/R1B2K2 w kq - 0 1"]\n[SetUp "1"]\n\n1. Qxb7 Qh1# *', 0, 'b')
    expect(['blunder', 'mistake']).toContain(c.cls)
    expect(c.text).toMatch(/Matt im nächsten Zug/)
    expect(c.better).toMatch(/zögert das Matt|Besser war/)
    expect(c.better).not.toMatch(/hält die Stellung/)
  })
  it('Elefantenfalle: nennt den Figurenverlust, nicht den Abzug', async () => {
    const c = await comment('1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Nbd7 5. cxd5 exd5 6. Nxd5 Nxd5 7. Bxd8 Bb4+ *', 10, 'w')
    expect(c.cls).toBe('blunder')
    expect(c.text).toMatch(/deinen Springer für einen Bauern/)
    expect(c.tags).not.toContain('Materialgewinn')
  })
  it('Buchzug nennt die Eröffnung', async () => {
    const c = await comment('1. e4 c5 2. Nf3 d6 *', 1, 'w')
    expect(c.cls).toBe('book')
    expect(all(c)).toMatch(/Sizilianische Verteidigung/)
  })
  it('jeder Zug bekommt einen vollständigen Kommentar ohne Platzhalter', async () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1'
    const game = parseGame(pgn)
    const analysis = await analyzeGame([engine], 'g', game, { depth: 12 })
    const opening = await findOpening(game.fens)
    for (const me of ['w', 'b', null] as const)
      for (let ply = 0; ply < game.moves.length; ply++) {
        const c = explainMove({ ply, game, analysis, opening, me })
        const text = all(c)
        expect(c.text.length, text).toBeGreaterThan(10)
        expect(text).not.toMatch(/undefined|null|NaN|\s{2,}|\.\.|\s\./)
        if (me === null) expect(text).not.toMatch(/\b(du|dein\w*|dir|dich)\b/i)
      }
  })
})

import type { CSSProperties, ReactNode } from 'react'
import type { MoveClass } from '../chess/types'
import './figure.css'

export type Animal = 'lola' | 'nico' | 'shoki'
/** Jede Zugkategorie hat ihre eigene Reaktion, dazu kommt das Schachmatt. */
export type Mood = MoveClass | 'mate'
/** Gesicht: `mate` feiert den Sieg, `mated` leidet mit. */
export type Face = Mood | 'mated'

type EyeKind = 'open' | 'happy' | 'wink' | 'stars' | 'wide' | 'sad' | 'follow' | 'read' | 'doubt'
type MouthKind = 'smile' | 'laugh' | 'grin' | 'flat' | 'sad' | 'gasp' | 'lick'
interface Look {
  eyes: EyeKind
  mouth: MouthKind
  /** Winkel der Brauen: positiv = besorgt, negativ = entschlossen */
  brows: number
  /** Ohren in Grad nach außen */
  ears: number
  fx?: 'sparkles' | 'sparkle' | 'hearts' | 'question' | 'sweat' | 'flyby' | 'shock' | 'book' | 'confetti' | 'cloud'
  crown?: true
  paws?: 'cover' | 'cheer'
}

const LOOKS: Record<Face, Look> = {
  mate: { eyes: 'happy', mouth: 'laugh', brows: -4, ears: 4, fx: 'confetti', paws: 'cheer', crown: true },
  mated: { eyes: 'sad', mouth: 'sad', brows: 20, ears: 24, fx: 'cloud' },
  brilliant: { eyes: 'stars', mouth: 'laugh', brows: -6, ears: -6, fx: 'sparkles', paws: 'cheer' },
  great: { eyes: 'wink', mouth: 'grin', brows: -8, ears: -3, fx: 'sparkle' },
  best: { eyes: 'happy', mouth: 'laugh', brows: 0, ears: 0, fx: 'hearts' },
  excellent: { eyes: 'open', mouth: 'grin', brows: 0, ears: 0 },
  good: { eyes: 'open', mouth: 'smile', brows: 0, ears: 0 },
  book: { eyes: 'read', mouth: 'smile', brows: 0, ears: 0, fx: 'book' },
  inaccuracy: { eyes: 'doubt', mouth: 'flat', brows: -10, ears: 4, fx: 'question' },
  mistake: { eyes: 'sad', mouth: 'sad', brows: 16, ears: 16, fx: 'sweat' },
  miss: { eyes: 'follow', mouth: 'gasp', brows: 8, ears: 2, fx: 'flyby' },
  blunder: { eyes: 'wide', mouth: 'gasp', brows: 12, ears: 20, fx: 'shock', paws: 'cover' },
}
/** Eigenheiten der drei, abgeschaut von ihren Fotos */
const OWN: Partial<Record<Animal, Partial<Record<Face, Partial<Look>>>>> = {
  nico: { excellent: { mouth: 'lick' }, great: { eyes: 'happy', mouth: 'grin' } },
  shoki: { great: { eyes: 'open', mouth: 'grin' }, inaccuracy: { eyes: 'doubt', mouth: 'flat', brows: -14 }, best: { mouth: 'grin' }, mated: { mouth: 'flat' } },
}
const lookOf = (animal: Animal, mood: Face): Look => ({ ...LOOKS[mood], ...OWN[animal]?.[mood] })

interface Anatomy {
  /** Höhe, auf der die Krone sitzt */
  crown: number
  eye: { dx: number; y: number; r: number }
  brow: { dx: number; y: number; color: string; width: number }
  nose: number
  /** Mittelpunkt des Mauls */
  mouth: { y: number; w: number; line: string }
}
/** Nico hatte nur sein rechtes Vorderbein, das linke wurde amputiert. Vom Betrachter aus fehlt also das rechte. */
const LEGS: Record<Animal, (-1 | 1)[]> = { lola: [-1, 1], nico: [-1], shoki: [-1, 1] }

const FACE: Record<Animal, Anatomy> = {
  lola: { crown: 56, eye: { dx: 37, y: 98, r: 12.5 }, brow: { dx: 36, y: 76, color: '#6f4020', width: 6 }, nose: 121, mouth: { y: 143, w: 26, line: '#120d0b' } },
  nico: { crown: 62, eye: { dx: 28, y: 104, r: 11 }, brow: { dx: 29, y: 83, color: '#f3d3a4', width: 9 }, nose: 124, mouth: { y: 143, w: 17, line: '#5b2f1b' } },
  shoki: { crown: 62, eye: { dx: 35, y: 106, r: 18 }, brow: { dx: 33, y: 78, color: '#57524f', width: 5 }, nose: 131, mouth: { y: 142, w: 16, line: '#5a4a44' } },
}

const star = (cx: number, cy: number, r: number, inner = 0.42, points = 5) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (Math.PI * i) / points - Math.PI / 2
    const k = i % 2 ? r * inner : r
    return `${i ? 'L' : 'M'}${(cx + k * Math.cos(a)).toFixed(1)} ${(cy + k * Math.sin(a)).toFixed(1)}`
  }).join('') + 'Z'

/** Zotteliger Umriss: spitze Strähnen außen, weiche Kerben innen */
function shaggy(cx: number, cy: number, rx: number, ry: number, tufts: number, depth: number, lean = 0.35, seed = 1): string {
  const at = (a: number, k: number) => `${(cx + rx * k * Math.cos(a)).toFixed(1)} ${(cy + ry * k * Math.sin(a)).toFixed(1)}`
  const jitter = (i: number) => 1 + (((Math.sin(i * 12.9898 * seed) * 43758.5453) % 1) * depth) / 2.2
  const step = (Math.PI * 2) / tufts
  let d = `M${at(-Math.PI / 2, 1 - depth)}`
  for (let i = 0; i < tufts; i++) {
    const a = -Math.PI / 2 + i * step
    // Strähnen fallen nach unten: rechts im, links gegen den Uhrzeigersinn. Oben flach, unten steil.
    const down = Math.cos(a + step / 2) >= 0
    const tip = down ? 0.5 + lean : 0.5 - lean
    const p = (t: number, k: number) => at(a + step * t, k)
    d += `Q${p(down ? tip - 0.3 : tip - 0.04, 1 + depth * 0.1)} ${p(tip, jitter(i) + depth * 0.4)}Q${p(down ? tip + 0.04 : tip + 0.3, 1 + (down ? -0.4 : 0.1) * depth)} ${p(1, 1 - depth)}`
  }
  return d + 'Z'
}

// ---------- Augen ----------

function Eye({ animal, side, kind }: { animal: Animal; side: -1 | 1; kind: EyeKind }) {
  const { dx, y, r } = FACE[animal].eye
  const x = 120 + side * dx
  const ink = INK[animal]
  const closed = kind === 'happy' || (kind === 'wink' && side === 1)
  if (closed) return <path d={`M${x - r} ${y + 3}Q${x} ${y - r * 1.05} ${x + r} ${y + 3}`} fill="none" stroke={ink} strokeWidth="5.5" strokeLinecap="round" />
  if (kind === 'stars')
    return (
      <g className="c-star">
        <circle cx={x} cy={y} r={r * 1.18} fill={ink} />
        <path d={star(x, y, r * 1.02)} fill="#ffd45e" />
      </g>
    )
  if (kind === 'wide' && !LEGS[animal].includes(side))
    // Für dieses Auge gibt es keine Pfote: erst aufgerissen, dann fest zugekniffen, dazwischen ein kurzer Blick
    return (
      <>
        <g className="c-peek"><Pupil animal={animal} side={side} kind={kind} /></g>
        <path className="c-shut" d={`M${x + side * r} ${y - 8}L${x - side * r * 0.7} ${y + 1}L${x + side * r} ${y + 9}`} fill="none" stroke={ink} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    )
  return <Pupil animal={animal} side={side} kind={kind} />
}

function Pupil({ animal, side, kind }: { animal: Animal; side: -1 | 1; kind: EyeKind }) {
  const { dx, y, r } = FACE[animal].eye
  const x = 120 + side * dx
  const cat = animal === 'shoki'
  const ink = INK[animal]
  const wide = kind === 'wide'
  const big = wide ? 1.22 : 1
  // Zweifelnder Blick: ein Auge zusammengekniffen
  const squint = kind === 'doubt' && side === 1
  return (
    <g className={wide || kind === 'follow' || kind === 'read' ? undefined : 'c-blink'} style={{ transformOrigin: `${x}px ${y}px` }}>
      {(wide || cat || kind === 'follow') && <circle cx={x} cy={y} r={r * big + (cat ? 2.5 : 3)} fill={cat ? '#f0e9df' : '#fff'} />}
      {cat && <circle cx={x} cy={y} r={r * big} fill="#b9c063" />}
      {cat && <circle cx={x} cy={y} r={r * big} fill="none" stroke="#7f8a3c" strokeWidth="2.5" />}
      <g className={kind === 'follow' ? 'c-follow' : kind === 'read' ? 'c-read' : undefined}>
        {cat
          ? <ellipse cx={x} cy={y} rx={wide ? 5 : kind === 'doubt' ? 5 : 9.5} ry={wide ? 9 : 13.5} fill={ink} />
          : <><circle cx={x} cy={y} r={wide ? r * 0.72 : kind === 'follow' ? r * 0.85 : r} fill="#3a2115" /><circle cx={x} cy={y} r={wide ? r * 0.42 : kind === 'follow' ? r * 0.6 : r * 0.72} fill={ink} /></>}
        <circle cx={x + r * 0.32} cy={y - r * 0.38} r={r * (cat ? 0.2 : 0.27)} fill="#fff" />
        {!wide && <circle cx={x - r * 0.3} cy={y + r * 0.36} r={r * 0.12} fill="#fff" opacity="0.8" />}
      </g>
      {kind === 'sad' && <Lid x={x} y={y} r={r} level={-0.5} tilt={side * 22} fill={LID[animal]} ink={ink} />}
      {kind === 'read' && <Lid x={x} y={y} r={r} level={-0.62} tilt={0} fill={LID[animal]} ink={ink} />}
      {squint && <><Lid x={x} y={y} r={r} level={0.05} tilt={-side * 6} fill={LID[animal]} ink={ink} /><Lid x={x} y={y} r={r} level={-0.5} tilt={180 - side * 6} fill={LID[animal]} ink={ink} /></>}
    </g>
  )
}
const INK: Record<Animal, string> = { lola: '#1a110d', nico: '#1c120d', shoki: '#2b2523' }
const LID: Record<Animal, string> = { lola: '#8c552d', nico: '#cf9558', shoki: '#aaa39b' }

/** Augenlid als Kreisabschnitt. `level` von -1 (offen) bis 1 (geschlossen) */
function Lid({ x, y, r, level, tilt, fill, ink }: { x: number; y: number; r: number; level: number; tilt: number; fill: string; ink: string }) {
  const R = r + 4
  const h = Math.sqrt(R * R - (level * r) ** 2)
  const edge = y + level * r
  return (
    <g transform={`rotate(${tilt} ${x} ${y})`}>
      <path d={`M${x - h} ${edge}A${R} ${R} 0 ${level > 0 ? 1 : 0} 1 ${x + h} ${edge}Z`} fill={fill} />
      <path d={`M${x - h} ${edge}H${x + h}`} stroke={ink} strokeWidth="3.5" strokeLinecap="round" />
    </g>
  )
}

function Brows({ animal, look }: { animal: Animal; look: Look }) {
  const { dx, y, color, width } = FACE[animal].brow
  return (
    <>
      {([-1, 1] as const).map((s) => {
        const raised = look.eyes === 'doubt' && s === -1 ? -7 : look.eyes === 'wide' || look.eyes === 'stars' ? -5 : 0
        const x = 120 + s * dx
        return (
          <path key={s} d={`M${x - 11} ${y + 2}Q${x} ${y - 6} ${x + 11} ${y + 2}`} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round"
            transform={`translate(0 ${raised}) rotate(${s * look.brows} ${x} ${y})`} />
        )
      })}
    </>
  )
}

function Mouth({ animal, kind }: { animal: Animal; kind: MouthKind }) {
  const { mouth: { y, w, line }, nose } = FACE[animal]
  const stroke = { fill: 'none', stroke: line, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const stem = `M120 ${nose + 7}V${y - 2}`
  const tongue = '#ee8f92'
  switch (kind) {
    case 'smile': return <path d={`${stem}M${120 - w} ${y - 4}Q${120 - w * 0.5} ${y + 7} 120 ${y - 2}Q${120 + w * 0.5} ${y + 7} ${120 + w} ${y - 4}`} {...stroke} />
    case 'grin': return (
      <>
        <path d={`M${120 - w} ${y - 5}Q${120 - w * 0.5} ${y + 5} 120 ${y - 2}Q${120 + w * 0.5} ${y + 5} ${120 + w} ${y - 5}Q${120 + w * 0.8} ${y + 15} 120 ${y + 15}Q${120 - w * 0.8} ${y + 15} ${120 - w} ${y - 5}Z`} fill="#5c1f1f" stroke={line} strokeWidth="3.5" strokeLinejoin="round" />
        <path d={`M${120 - w * 0.5} ${y + 10}Q120 ${y + 1} ${120 + w * 0.5} ${y + 10}Q120 ${y + 19} ${120 - w * 0.5} ${y + 10}Z`} fill={tongue} />
        <path d={stem} {...stroke} />
      </>
    )
    case 'laugh': return (
      <>
        <path d={`M${120 - w} ${y - 6}Q${120 - w * 0.5} ${y + 5} 120 ${y - 2}Q${120 + w * 0.5} ${y + 5} ${120 + w} ${y - 6}Q${120 + w * 0.95} ${y + 25} 120 ${y + 25}Q${120 - w * 0.95} ${y + 25} ${120 - w} ${y - 6}Z`} fill="#5c1f1f" stroke={line} strokeWidth="3.5" strokeLinejoin="round" />
        <path className="c-tongue" d={`M${120 - w * 0.55} ${y + 11}Q120 ${y + 4} ${120 + w * 0.55} ${y + 11}V${y + 22}Q${120 + w * 0.5} ${y + (animal === 'shoki' ? 25 : 34)} 120 ${y + (animal === 'shoki' ? 25 : 34)}Q${120 - w * 0.5} ${y + (animal === 'shoki' ? 25 : 34)} ${120 - w * 0.55} ${y + 22}Z`} fill={tongue} />
        <path d={`M120 ${y + 12}V${y + 22}`} stroke="#d4696f" strokeWidth="2.5" strokeLinecap="round" />
        <path d={stem} {...stroke} />
      </>
    )
    case 'lick': return (
      <>
        <path d={`${stem}M${120 - w} ${y - 4}Q${120 - w * 0.5} ${y + 7} 120 ${y - 2}Q${120 + w * 0.5} ${y + 7} ${120 + w} ${y - 4}`} {...stroke} />
        <path className="c-lick" d={`M${120 - 8} ${y + 2}Q${120 - 13} ${y - 26} 120 ${y - 30}Q${120 + 13} ${y - 26} ${120 + 8} ${y + 2}Q120 ${y + 8} ${120 - 8} ${y + 2}Z`} fill={tongue} stroke="#d4696f" strokeWidth="2" style={{ transformOrigin: `120px ${y + 3}px` }} />
      </>
    )
    case 'flat': return <path d={`${stem}M${120 - w * 0.75} ${y + 3}Q120 ${y - 5} ${120 + w * 0.8} ${y - 1}`} {...stroke} />
    case 'sad': return <path className="c-lip" d={`${stem}M${120 - w * 0.85} ${y + 8}Q120 ${y - 11} ${120 + w * 0.85} ${y + 8}`} {...stroke} />
    case 'gasp': return <><path d={stem} {...stroke} /><ellipse className="c-gasp" cx="120" cy={y + 9} rx={w * 0.46} ry="11" fill="#5c1f1f" stroke={line} strokeWidth="3.5" style={{ transformOrigin: `120px ${y}px` }} /></>
  }
}

// ---------- Die drei ----------

const paw = (x: number, y: number, fill: string, toes: string, flip = 1) => (
  <g transform={`translate(${x} ${y}) scale(${flip} 1)`}>
    <path d="M-20 170V20C-26 0 -19 -18 0 -19C19 -18 26 0 20 20V170Z" fill={fill} stroke={toes} strokeWidth="3" />
    <path d="M-7 -14V-3M7 -14V-3" stroke={toes} strokeWidth="3.5" strokeLinecap="round" />
  </g>
)

function Lola({ look }: { look: Look }) {
  const coat = '#c67d3d', dark = '#a9632b', light = '#dc9b5a', mask = '#4a3a34'
  const ear = (s: 1 | -1) => (
    <g className={s < 0 ? 'c-ear-l' : 'c-ear-r'} transform={`rotate(${s * look.ears} ${120 + s * 52} 66)`}>
      <g transform={s < 0 ? undefined : 'translate(240 0) scale(-1 1)'}>
        <path d="M84 50C66 30 38 30 22 48C31 51 36 58 37 68C40 88 58 90 70 80Z" fill={dark} />
        <path d="M72 53C60 41 44 41 35 48C44 53 47 62 48 72C54 78 63 74 67 68Z" fill="#dba79a" />
        <path d="M22 48C31 51 36 58 37 68C40 60 41 52 35 47C30 45 26 45 22 48Z" fill="#8f5122" />
      </g>
    </g>
  )
  return {
    back: <path className="c-tail" d="M188 214C214 208 226 186 221 168" fill="none" stroke={dark} strokeWidth="12" strokeLinecap="round" style={{ transformOrigin: '188px 214px' }} />,
    body: (
      <>
        <path d="M50 300V240C46 200 70 166 120 166C170 166 194 200 190 240V300Z" fill={dark} />
        <path d="M66 300V240C64 204 84 176 120 176C156 176 176 204 174 240V300Z" fill={coat} />
        <path d="M120 190C134 190 140 206 136 222C132 236 108 236 104 222C100 206 106 190 120 190Z" fill="#f2dfc6" />
      </>
    ),
    head: (
      <>
        {ear(-1)}{ear(1)}
        <path d="M46 98C44 62 74 42 106 43Q120 47 134 43C166 42 196 62 194 98C198 128 182 154 154 164C136 170 104 170 86 164C58 154 42 128 46 98Z" fill={coat} />
        <path d="M46 98C44 128 58 154 86 164C80 150 60 140 58 112C56 92 60 74 72 58C54 66 45 80 46 98ZM194 98C196 128 182 154 154 164C160 150 180 140 182 112C184 92 180 74 168 58C186 66 195 80 194 98Z" fill={dark} opacity="0.65" />
        <path d="M120 54C112 66 113 84 120 92C127 84 128 66 120 54Z" fill={dark} opacity="0.55" />
        <ellipse cx="82" cy="71" rx="17" ry="9" fill={light} transform="rotate(-14 82 71)" /><ellipse cx="158" cy="71" rx="17" ry="9" fill={light} transform="rotate(14 158 71)" />
        <ellipse cx="83" cy="99" rx="22" ry="19" fill="#7d4a27" /><ellipse cx="157" cy="99" rx="22" ry="19" fill="#7d4a27" />
        <path d="M120 98C138 98 146 110 156 120C170 134 168 158 148 166C134 172 106 172 92 166C72 158 70 134 84 120C94 110 102 98 120 98Z" fill={mask} />
        <path d="M84 134C82 146 88 156 98 160M156 134C158 146 152 156 142 160" stroke="#5f4c44" strokeWidth="5" fill="none" strokeLinecap="round" />
      </>
    ),
    nose: <><path d="M120 134C108 134 99 125 101 116C103 108 111 106 120 106C129 106 137 108 139 116C141 125 132 134 120 134Z" fill="#15100e" /><ellipse cx="113" cy="112" rx="7" ry="3.5" fill="#fff" opacity="0.35" /></>,
    paws: (s: 1 | -1) => paw(120 + s * 38, 0, coat, dark, s),
  }
}

function Nico({ look }: { look: Look }) {
  const gold = '#dba268', light = '#efc792', deep = '#bd7f48', rust = '#a8623a'
  const ear = (s: 1 | -1) => (
    <g className={s < 0 ? 'c-ear-l' : 'c-ear-r'} transform={`rotate(${s * look.ears * 1.3} ${120 + s * 42} 74)`}>
      <g transform={s < 0 ? undefined : 'translate(240 0) scale(-1 1)'}>
        <path d="M56 84C46 54 44 28 52 10C74 16 98 38 106 62Z" fill="#9a5d3b" />
        <path d="M63 76C55 52 53 34 57 21C73 28 88 44 95 60Z" fill="#5f3123" />
        <path d="M60 84L64 60L72 72L80 50L88 66L98 48L106 66Z" fill={light} />
      </g>
    </g>
  )
  return {
    back: <path className="c-tail" d="M184 214C206 204 212 184 204 166" fill="none" stroke="#4d4845" strokeWidth="15" strokeLinecap="round" style={{ transformOrigin: '184px 214px' }} />,
    body: (
      <>
        <path d="M58 300V240C54 202 78 172 120 172C162 172 186 202 182 240V300Z" fill="#4d4845" />
        <path d="M84 204C96 212 144 212 156 204L152 222L160 220L152 240V300H88V240L80 220L88 222Z" fill={gold} />
        <path d="M104 212l4 14 5 -9 7 14 7 -14 5 9 4 -14Z" fill={light} />
        <path d="M76 184C100 200 140 200 164 184L167 197C142 214 98 214 73 197Z" fill="#1d2230" />
        <path d="M94 196h4v-4h4v4h4v4h-4v4h-4v-4h-4zM138 196h4v-4h4v4h4v4h-4v4h-4v-4h-4z" fill="#dfe3e6" transform="translate(-2 0)" />
        <g className="c-tag" style={{ transformOrigin: '120px 206px' }}><circle cx="120" cy="208" r="4" fill="none" stroke="#dfe3e6" strokeWidth="2.5" /><ellipse cx="120" cy="222" rx="9" ry="11" fill="#35a86b" stroke="#dfe3e6" strokeWidth="2" /><path d="M116 224a4 3.2 0 0 0 8 0a4 3.2 0 0 0-8 0M116 218h.01M120 216h.01M124 218h.01" stroke="#eafff3" strokeWidth="2.6" strokeLinecap="round" fill="#eafff3" /></g>
      </>
    ),
    head: (
      <>
        {ear(-1)}{ear(1)}
        <path d={shaggy(120, 113, 71, 66, 18, 0.14, 0.32, 1)} fill={deep} />
        <path d={shaggy(120, 107, 63, 59, 16, 0.12, 0.32, 2)} fill={gold} />
        <path d="M58 118C62 132 60 146 54 156C68 154 78 144 82 130ZM182 118C178 132 180 146 186 156C172 154 162 144 158 130Z" fill={light} opacity="0.75" />
        <path d="M120 52C110 58 104 66 102 78L110 72L112 84L120 74L128 84L130 72L138 78C136 66 130 58 120 52Z" fill={light} />
        <ellipse cx="92" cy="106" rx="16" ry="14" fill={rust} opacity="0.5" /><ellipse cx="148" cy="106" rx="16" ry="14" fill={rust} opacity="0.5" />
        <path d="M112 84C108 100 106 110 108 118H132C134 110 132 100 128 84Z" fill={rust} opacity="0.55" />
        <path d="M92 140C86 158 92 178 104 186L106 178L113 190L120 180L127 190L134 178L136 186C148 178 154 158 148 140Z" fill={rust} />
        <path d="M120 121C104 116 86 124 74 142C80 142 84 142 87 141C84 149 80 154 75 158C84 159 92 157 98 152C98 158 97 163 94 168C106 165 116 154 120 138C124 154 134 165 146 168C143 163 142 158 142 152C148 157 156 159 165 158C160 154 156 149 153 141C156 142 160 142 166 142C154 124 136 116 120 121Z" fill={light} />
      </>
    ),
    nose: <><path d="M120 134C110 134 103 127 105 120C107 113 113 112 120 112C127 112 133 113 135 120C137 127 130 134 120 134Z" fill="#17120f" /><ellipse cx="114.5" cy="117" rx="5.5" ry="2.8" fill="#fff" opacity="0.4" /></>,
    paws: (s: 1 | -1) => (
      <g transform={`translate(${120 + s * 30} 0)`}>
        <path d="M-18 170V14H18V170Z" fill={gold} />
        <path d="M-18 60V170M18 60V170" stroke={deep} strokeWidth="3" />
        <path d="M-17 40l-6 14 6 -2 -5 16 5 -2 -5 18 5 -4V40ZM17 40l6 14 -6 -2 5 16 -5 -2 5 18 -5 -4V40Z" fill={gold} />
        <path d={shaggy(0, 8, 22, 26, 11, 0.12, 0.3, 4 + s)} fill={gold} />
        <path d="M-6 -12V-3M6 -12V-3" stroke={deep} strokeWidth="3.5" strokeLinecap="round" />
      </g>
    ),
  }
}

function Shoki({ look }: { look: Look }) {
  const grey = '#96918b', dark = '#6f6a66', stripe = '#5b5653', cream = '#efe6da', pale = '#b8b1a8'
  const ear = (s: 1 | -1) => (
    <g className={s < 0 ? 'c-ear-l' : 'c-ear-r'} transform={`rotate(${s * look.ears * 1.5} ${120 + s * 50} 66)`}>
      <g transform={s < 0 ? undefined : 'translate(240 0) scale(-1 1)'}>
        <path d="M46 88C40 58 42 34 50 20C70 28 92 42 102 58Z" fill={dark} />
        <path d="M55 74C51 56 52 42 56 33C68 39 82 49 89 58Z" fill="#d8bdb0" />
        <path d="M58 72L62 52L68 64L76 50L80 62Z" fill={cream} opacity="0.8" />
      </g>
    </g>
  )
  return {
    back: <g className="c-tail" style={{ transformOrigin: '182px 226px' }}><path d="M180 228C216 226 226 196 212 172" fill="none" stroke={dark} strokeWidth="19" strokeLinecap="round" /><path d="M205 217l9 12M214 199l15 4M212 180l14-6" stroke={stripe} strokeWidth="6" strokeLinecap="round" /></g>,
    body: (
      <>
        <path d="M50 300V240C46 200 74 170 120 170C166 170 194 200 190 240V300Z" fill={dark} />
        <path d="M64 300V240C62 206 84 178 120 178C156 178 178 206 176 240V300Z" fill={grey} />
        <path d="M96 182C100 206 104 226 120 240C136 226 140 206 144 182C130 190 110 190 96 182Z" fill={cream} />
        <path d="M66 214l18 4M64 230l16 2M174 214l-18 4M176 230l-16 2" stroke={stripe} strokeWidth="6" strokeLinecap="round" />
      </>
    ),
    head: (
      <>
        {ear(-1)}{ear(1)}
        <path d="M40 112C38 74 72 52 120 52C168 52 202 74 200 112C202 146 172 172 120 172C68 172 38 146 40 112Z" fill={grey} />
        <path d="M40 112C38 146 68 172 120 172C90 164 58 150 54 118C52 98 58 80 72 66C52 76 40 92 40 112ZM200 112C202 146 172 172 120 172C150 164 182 150 186 118C188 98 182 80 168 66C188 76 200 92 200 112Z" fill={dark} opacity="0.55" />
        <path d="M120 54V74M104 56C106 64 106 70 103 77M136 56C134 64 134 70 137 77" stroke={stripe} strokeWidth="6.5" strokeLinecap="round" fill="none" />
        <path d="M44 122l18 1M48 137l17-4M196 122l-18 1M192 137l-17-4" stroke={stripe} strokeWidth="5" strokeLinecap="round" />
        <path d="M85 78C70 84 62 96 62 108C64 122 74 130 86 130L104 122L112 100C108 86 98 78 85 78ZM155 78C170 84 178 96 178 108C176 122 166 130 154 130L136 122L128 100C132 86 142 78 155 78Z" fill={pale} />
        <path d="M120 122C104 120 86 132 88 148C90 162 108 168 120 168C132 168 150 162 152 148C154 132 136 120 120 122Z" fill={cream} />
        <path d="M94 146h.01M101 152h.01M96 155h.01M146 146h.01M139 152h.01M144 155h.01" stroke="#a79b90" strokeWidth="3" strokeLinecap="round" />
        <path className="c-whiskers" d="M84 144L38 136M84 151L36 153M86 158L42 169M156 144L202 136M156 151L204 153M154 158L198 169" stroke="#d6cfc5" strokeWidth="2.2" strokeLinecap="round" />
      </>
    ),
    nose: <path d="M120 137C116 137 109 131 110 127C111 124 129 124 130 127C131 131 124 137 120 137Z" fill="#b5654a" stroke="#4a2e26" strokeWidth="2.5" strokeLinejoin="round" />,
    paws: (s: 1 | -1) => paw(120 + s * 36, 0, grey, stripe, s),
  }
}
const ANIMALS = { lola: Lola, nico: Nico, shoki: Shoki }

// ---------- Effekte ----------

const spark = (x: number, y: number, r: number, i: number, color = '#ffd45e') => <path key={i} className="c-spark" d={star(x, y, r, 0.28, 4)} fill={color} style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${i * 0.17}s` }} />
const heart = (x: number, y: number, k: number, i: number) => <path key={i} className="c-heart" d="M0 6C-14 -4 -9 -15 0 -8C9 -15 14 -4 0 6Z" transform={`translate(${x} ${y}) scale(${k})`} fill="#ef7f86" style={{ animationDelay: `${i * 0.45}s` }} />

const CONFETTI = ['#f0c04e', '#3fa79c', '#e8695c', '#5b93d6', '#eef1ef']
const confetti = [[22, 60], [44, 18], [70, 96], [92, -6], [146, 4], [170, 84], [196, 22], [220, 66], [30, 150], [212, 140], [8, 104], [232, 112]] as const
const drops = [[78, 66], [100, 96], [122, 58], [144, 88], [164, 70]] as const

function Crown({ y }: { y: number }) {
  return (
    <g transform={`translate(120 ${y})`}>
      <g className="c-crown">
        <path d="M-33 0L-41 -33L-19 -17L0 -42L19 -17L41 -33L33 0Q0 8 -33 0Z" fill="#f0c04e" stroke="#9a6a17" strokeWidth="4" strokeLinejoin="round" />
        <path d="M-34 -9Q0 -1 34 -9" fill="none" stroke="#9a6a17" strokeWidth="3" />
        <circle cx="0" cy="-14" r="5" fill="#cf3345" /><circle cx="-20" cy="-15" r="3.6" fill="#0c857b" /><circle cx="20" cy="-15" r="3.6" fill="#0c857b" />
        <circle cx="-41" cy="-34" r="4.5" fill="#f7d987" /><circle cx="0" cy="-43" r="4.5" fill="#f7d987" /><circle cx="41" cy="-34" r="4.5" fill="#f7d987" />
      </g>
    </g>
  )
}

function Effects({ animal, fx }: { animal: Animal; fx: Look['fx'] }): ReactNode {
  switch (fx) {
    case 'sparkles': return <>{[[30, 40, 15], [208, 34, 18], [18, 120, 10], [224, 112, 12], [120, 16, 11]].map(([x, y, r], i) => spark(x, y, r, i))}</>
    case 'sparkle': return <>{spark(206, 48, 18, 0)}{spark(224, 78, 9, 2)}</>
    case 'hearts': return <>{heart(28, 60, 1.1, 0)}{heart(212, 48, 1.4, 1)}{heart(222, 88, 0.9, 2)}</>
    case 'question': return <text className="c-question" x="204" y="66" fontSize="54" fontWeight="800" fill="#f0cf3c" fontFamily="'Atkinson Hyperlegible Next', sans-serif" textAnchor="middle" style={{ transformOrigin: '204px 60px' }}>?</text>
    case 'sweat': return <path className="c-sweat" d="M196 62C188 76 186 82 186 87A10 10 0 0 0 206 87C206 82 204 76 196 62Z" fill="#8fd0ee" />
    case 'confetti': return <>{confetti.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><rect className="c-confetti" x="-5" y="-3.5" width="10" height="7" rx="1.5" fill={CONFETTI[i % CONFETTI.length]} style={{ animationDelay: `${(i * 0.37) % 1.8}s` }} /></g>)}</>
    case 'cloud': return (
      <>
        {drops.map(([x, y], i) => <path key={i} className="c-drop" d={`M${x} ${y - 9}C${x - 4} ${y - 2} ${x - 5} ${y} ${x - 5} ${y + 3}A5 5 0 0 0 ${x + 5} ${y + 3}C${x + 5} ${y} ${x + 4} ${y - 2} ${x} ${y - 9}Z`} fill="#8fd0ee" style={{ animationDelay: `${(i * 0.43) % 1.2}s` }} />)}
        <g className="c-cloud">
          <path d="M72 44C54 44 46 32 52 21C56 12 68 9 76 13C80 -3 104 -10 118 2C128 -9 152 -6 157 9C172 5 188 14 187 28C186 39 178 44 168 44Z" fill="#93a2a9" stroke="#6b7a82" strokeWidth="4" strokeLinejoin="round" />
          <path d="M66 25C68 18 76 17 82 21M98 8C104 2 114 4 118 11" fill="none" stroke="#c3ced2" strokeWidth="4" strokeLinecap="round" />
        </g>
      </>
    )
    case 'shock': return <g className="c-shock" stroke="#ff8b7e" strokeWidth="7" strokeLinecap="round"><path d="M120 8V24M66 14L74 28M174 14L166 28M26 44L40 52M214 44L200 52" /></g>
    case 'flyby': return (
      <g className="c-flyby">
        {animal === 'shoki'
          ? <g><path d="M-26 0C-14 -16 10 -14 20 0C10 14 -14 16 -26 0Z" fill="#7fb7d6" /><path d="M16 0L34 -12V12Z" fill="#5f9cbe" /><circle cx="-15" cy="-3" r="2.6" fill="#1b2023" /><path d="M-6 -7Q-2 0 -6 7" stroke="#5f9cbe" strokeWidth="2.5" fill="none" /></g>
          : <g fill="#f3ead9" stroke="#cdbfa6" strokeWidth="2.5"><path d="M-14 -5H14C10 -14 22 -19 26 -10C35 -12 36 2 27 2C36 6 30 18 22 13C16 16 12 10 14 5H-14C-10 14 -22 19 -26 10C-35 12 -36 -2 -27 -2C-36 -6 -30 -18 -22 -13C-16 -16 -12 -10 -14 -5Z" /></g>}
      </g>
    )
    case 'book': return (
      <g className="c-book">
        <path d="M120 206C100 194 74 192 48 197V240H192V197C166 192 140 194 120 206Z" fill="#8f6a47" />
        <path d="M120 212C102 201 78 199 56 203V240H120ZM120 212C138 201 162 199 184 203V240H120Z" fill="#f6f1e6" />
        <path d="M120 210V240" stroke="#cbbfa8" strokeWidth="3" /><path d="M68 214Q88 212 106 220M68 225Q88 223 106 231M172 214Q152 212 134 220M172 225Q152 223 134 231" stroke="#b7ab95" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    )
  }
  return null
}

function Glasses({ animal }: { animal: Animal }) {
  const { dx, y, r } = FACE[animal].eye
  const R = r + (animal === 'shoki' ? 6 : 10)
  return (
    <g fill="rgb(255 255 255 / 0.07)" stroke="#2a211a" strokeWidth="5">
      <circle cx={120 - dx} cy={y + 1} r={R} /><circle cx={120 + dx} cy={y + 1} r={R} />
      <path d={`M${120 - dx + R} ${y - 1}Q120 ${y - 8} ${120 + dx - R} ${y - 1}`} fill="none" />
    </g>
  )
}

const FEELING: Record<Face, string> = {
  mate: 'feiert mit Krone und Konfetti', mated: 'sitzt unter einer Regenwolke',
  brilliant: 'jubelt', great: 'zwinkert stolz', best: 'strahlt', excellent: 'freut sich', good: 'nickt zufrieden', book: 'liest im Eröffnungsbuch',
  inaccuracy: 'legt den Kopf schief', mistake: 'macht sich Sorgen', miss: 'schaut der Chance hinterher', blunder: 'hält sich die Augen zu',
}

/** Animierte Figur. `loops` begrenzt die Reaktion, danach atmet und blinzelt sie nur noch ruhig weiter. */
export function Figure({ animal, mood, name, loops }: { animal: Animal; mood: Face; name: string; loops?: number }) {
  const look = lookOf(animal, mood)
  const parts = ANIMALS[animal]({ look })
  const legs = (pose: 'hold' | 'cover' | 'cheer') => LEGS[animal].map((s) => <g key={s} className={`c-${pose}-${s < 0 ? 'l' : 'r'}`}>{parts.paws(s)}</g>)
  return (
    <svg viewBox="0 0 240 240" className="companion" data-animal={animal} data-mood={mood} role="img" aria-label={`${name} ${FEELING[mood]}`} style={{ '--loops': loops ?? 'infinite' } as CSSProperties}>
      <g className="c-all">
        {parts.back}
        <g className="c-body">{parts.body}</g>
        <g className="c-head">
          {parts.head}
          {!(animal === 'nico') && <Brows animal={animal} look={look} />}
          <Eye animal={animal} side={-1} kind={look.eyes} />
          <Eye animal={animal} side={1} kind={look.eyes} />
          {animal === 'nico' && <Brows animal={animal} look={look} />}
          {mood === 'book' && <Glasses animal={animal} />}
          <Mouth animal={animal} kind={look.mouth} />
          {parts.nose}
          {look.mouth === 'lick' && <Mouth animal={animal} kind="lick" />}
          {look.crown && <Crown y={FACE[animal].crown} />}
        </g>
        {look.fx === 'book' && <><Effects animal={animal} fx="book" />{legs('hold')}</>}
        {look.paws === 'cover' && <g className="c-head">{legs('cover')}</g>}
        {look.paws === 'cheer' && legs('cheer')}
      </g>
      {look.fx !== 'book' && <Effects animal={animal} fx={look.fx} />}
    </svg>
  )
}

import type { Color } from '../chess/types'

/** Ein Zug des idealen Aufbaus. Der Gegner steht dabei still, außer `reply` ist für die Eröffnung unverzichtbar. */
export interface SetupStep {
  san: string
  why: string
  reply?: string
}

export interface OpeningDef {
  id: string
  color: Color
  group: string
  name: string
  tagline: string
  idea: string
  /** Züge, die schon auf dem Brett stehen, bevor der Aufbau beginnt */
  setupStart?: string[]
  setup: SetupStep[]
  /** Zug des Gegners, gegen den sich die Eröffnung richtet (nur Schwarz) */
  against?: string
  /** Festgelegte eigene Züge: bisherige Zugfolge → Zug. Nur an Weggabelungen nötig, die die Eröffnung ausmachen. */
  steer: Record<string, string>
}

const E4 = 'Mit dem Königsbauern'
const D4 = 'Mit dem Damenbauern'
const VS_E4 = 'Gegen 1. e4'
const VS_D4 = 'Gegen 1. d4'

export const OPENINGS: OpeningDef[] = [
  {
    id: 'italienisch', color: 'w', group: E4, name: 'Italienische Partie', tagline: 'Der Klassiker für den Einstieg',
    idea: 'Du entwickelst schnell, rochierst früh und richtest den Läufer auf f7, den schwächsten Punkt in der gegnerischen Stellung.',
    setup: [
      { san: 'e4', why: 'Besetzt das Zentrum und macht den Weg für Läufer und Dame frei.' },
      { san: 'Nf3', why: 'Entwickelt den Springer und zielt auf das Feld e5.' },
      { san: 'Bc4', why: 'Der Läufer schaut auf f7. Diesen Bauern deckt anfangs nur der König.' },
      { san: 'O-O', why: 'Der König steht sicher, und der Turm kommt ins Spiel.' },
      { san: 'd3', why: 'Stützt e4 und öffnet den Weg für den zweiten Läufer.' },
      { san: 'c3', why: 'Bereitet den Vorstoß nach d4 vor und gibt dem Läufer das Rückzugsfeld c2.' },
      { san: 'Re1', why: 'Der Turm deckt e4 und steht bereit, wenn sich das Zentrum öffnet.' },
      { san: 'Nbd2', why: 'Die letzte Leichtfigur kommt ins Spiel. Später zieht der Springer oft über f1 nach g3.' },
    ],
    steer: { '': 'e4', 'e4 e5': 'Nf3', 'e4 e5 Nf3 Nc6': 'Bc4', 'e4 c5': 'Nf3', 'e4 e6': 'd4', 'e4 c6': 'd4', 'e4 d5': 'exd5', 'e4 d6': 'd4' },
  },
  {
    id: 'spanisch', color: 'w', group: E4, name: 'Spanische Partie', tagline: 'Druck mit langem Atem',
    idea: 'Der Läufer auf b5 bedrängt den Springer, der e5 deckt. Du baust in Ruhe Druck auf und rückst später mit d4 vor.',
    setup: [
      { san: 'e4', why: 'Besetzt das Zentrum und öffnet Läufer und Dame.' },
      { san: 'Nf3', why: 'Greift e5 an, sobald dort ein Bauer steht.' },
      { san: 'Bb5', why: 'Zielt auf c6. Dort steht meist der Springer, der den Bauern e5 deckt.' },
      { san: 'O-O', why: 'Erst die Sicherheit des Königs, dann der Angriff.' },
      { san: 'Re1', why: 'Deckt e4, damit der Springer f3 frei wird.' },
      { san: 'c3', why: 'Bereitet d4 vor und hält dem Läufer den Rückweg nach c2 offen.' },
      { san: 'h3', why: 'Nimmt dem Gegner das Feld g4. So kann kein Läufer deinen Springer fesseln.' },
      { san: 'd4', why: 'Der große Vorstoß im Zentrum, jetzt gut vorbereitet.' },
    ],
    steer: { '': 'e4', 'e4 e5': 'Nf3', 'e4 e5 Nf3 Nc6': 'Bb5', 'e4 c5': 'Nf3', 'e4 e6': 'd4', 'e4 c6': 'd4', 'e4 d5': 'exd5', 'e4 d6': 'd4' },
  },
  {
    id: 'schottisch', color: 'w', group: E4, name: 'Schottische Partie', tagline: 'Früh öffnen, frei spielen',
    idea: 'Du öffnest das Zentrum schon im dritten Zug. Dein Springer landet stark auf d4, und deine Figuren finden leicht gute Felder.',
    setup: [
      { san: 'e4', reply: 'e5', why: 'Besetzt das Zentrum. Hier braucht es ausnahmsweise Gegenzüge, denn Schottisch lebt vom Tausch auf d4.' },
      { san: 'Nf3', reply: 'Nc6', why: 'Greift den Bauern e5 an.' },
      { san: 'd4', reply: 'exd4', why: 'Öffnet das Zentrum sofort.' },
      { san: 'Nxd4', why: 'Nimmt zurück. In der Mitte ist der Springer am stärksten.' },
      { san: 'Nc3', why: 'Deckt e4 und entwickelt den zweiten Springer.' },
      { san: 'Be3', why: 'Deckt den Springer d4 und macht Platz für die lange Rochade.' },
      { san: 'Qd2', why: 'Räumt das letzte Feld und verbindet Dame und Läufer auf der Diagonale nach h6.' },
      { san: 'O-O-O', why: 'Der Turm steht sofort auf der offenen d-Linie.' },
    ],
    steer: { '': 'e4', 'e4 e5': 'Nf3', 'e4 e5 Nf3 Nc6': 'd4', 'e4 c5': 'Nf3', 'e4 e6': 'd4', 'e4 c6': 'd4', 'e4 d5': 'exd5', 'e4 d6': 'd4' },
  },
  {
    id: 'wiener', color: 'w', group: E4, name: 'Wiener Partie', tagline: 'Angriff mit dem f-Bauern',
    idea: 'Der Springer geht zuerst nach c3. So bleibt der f-Bauer frei und kann nach f4 vorstoßen, um am Königsflügel anzugreifen.',
    setup: [
      { san: 'e4', why: 'Besetzt das Zentrum und öffnet Läufer und Dame.' },
      { san: 'Nc3', why: 'Deckt e4 und lässt den f-Bauern beweglich.' },
      { san: 'Bc4', why: 'Zielt auf f7, den schwächsten Punkt des Gegners.' },
      { san: 'd3', why: 'Festigt e4 und öffnet den Läufer c1.' },
      { san: 'f4', why: 'Der typische Vorstoß. Er greift das Zentrum an und öffnet dem Turm die f-Linie.' },
      { san: 'Nf3', why: 'Entwickelt hinter dem Bauern und macht die Rochade frei.' },
      { san: 'O-O', why: 'Der Turm steht nun direkt hinter dem f-Bauern.' },
    ],
    steer: { '': 'e4', 'e4 e5': 'Nc3', 'e4 c5': 'Nc3', 'e4 e6': 'd4', 'e4 c6': 'd4', 'e4 d5': 'exd5', 'e4 d6': 'd4' },
  },
  {
    id: 'damengambit', color: 'w', group: D4, name: 'Damengambit', tagline: 'Das Zentrum von der Seite angreifen',
    idea: 'Mit c4 bietest du einen Bauern an, um den Gegner aus der Mitte zu locken. Nimmt er, gehört dir das Zentrum, und den Bauern bekommst du meist zurück.',
    setup: [
      { san: 'd4', why: 'Besetzt das Zentrum. Die Dame deckt den Bauern von Anfang an.' },
      { san: 'c4', why: 'Das Gambit: Der c-Bauer greift d5 von der Seite an.' },
      { san: 'Nc3', why: 'Erhöht den Druck auf d5.' },
      { san: 'Nf3', why: 'Entwickelt und kontrolliert das wichtige Feld e5.' },
      { san: 'Bg5', why: 'Der Läufer kommt heraus, bevor e3 ihn einsperrt. Steht ein Springer auf f6, wird er gefesselt.' },
      { san: 'e3', why: 'Festigt d4 und öffnet den zweiten Läufer.' },
      { san: 'Bd3', why: 'Zielt auf den Königsflügel, vor allem auf h7.' },
      { san: 'O-O', why: 'Der König ist sicher, alle Leichtfiguren sind im Spiel.' },
    ],
    steer: { '': 'd4', 'd4 d5': 'c4', 'd4 Nf6': 'c4', 'd4 e6': 'c4', 'd4 e5': 'dxe5' },
  },
  {
    id: 'london', color: 'w', group: D4, name: 'Londoner System', tagline: 'Ein Aufbau gegen fast alles',
    idea: 'Du spielst fast immer dieselben Züge, egal was der Gegner macht. Der Läufer kommt nach f4, dahinter entsteht eine feste Bauernpyramide.',
    setup: [
      { san: 'd4', why: 'Besetzt das Zentrum, die Dame deckt den Bauern.' },
      { san: 'Bf4', why: 'Die Grundidee: Der Läufer kommt heraus, bevor e3 ihm den Weg versperrt.' },
      { san: 'e3', why: 'Stützt d4 und öffnet den anderen Läufer.' },
      { san: 'Nf3', why: 'Entwickelt und kontrolliert e5.' },
      { san: 'Bd3', why: 'Zielt auf h7 und macht die Rochade frei.' },
      { san: 'c3', why: 'Vollendet die Pyramide: c3 und e3 halten d4 fest.' },
      { san: 'Nbd2', why: 'Deckt den Springer f3 und kann später nach e5 oder e4 helfen.' },
      { san: 'O-O', why: 'Fertig. Der König steht sicher, und du kannst Pläne schmieden.' },
    ],
    steer: { '': 'd4', 'd4 d5': 'Bf4', 'd4 Nf6': 'Bf4', 'd4 e6': 'Bf4', 'd4 e5': 'dxe5' },
  },
  {
    id: 'offen', color: 'b', group: VS_E4, name: 'Klassisch mit 1… e5', tagline: 'Gesund und leicht zu verstehen',
    idea: 'Du nimmst dir gleich viel Platz im Zentrum, entwickelst jede Figur auf ihr natürliches Feld und rochierst früh.',
    against: 'e4',
    setup: [
      { san: 'e5', why: 'Nimmt sich denselben Platz im Zentrum wie Weiß.' },
      { san: 'Nc6', why: 'Entwickelt und deckt den Bauern e5.' },
      { san: 'Nf6', why: 'Entwickelt und greift einen weißen Bauern auf e4 an.' },
      { san: 'Bc5', why: 'Der Läufer zielt auf f2, den schwächsten Punkt von Weiß.' },
      { san: 'd6', why: 'Deckt e5 noch einmal und öffnet den zweiten Läufer.' },
      { san: 'O-O', why: 'Der König steht sicher, der Turm kommt ins Spiel.' },
      { san: 'a6', why: 'Gibt dem Läufer das Rückzugsfeld a7, falls er angegriffen wird.' },
      { san: 'h6', why: 'Nimmt Weiß das Feld g5. So wird dein Springer nicht gefesselt.' },
    ],
    steer: { e4: 'e5', 'e4 e5 Nf3': 'Nc6', 'e4 e5 Nf3 Nc6 Bc4': 'Nf6', 'e4 e5 Nf3 Nc6 Bb5': 'a6', 'e4 e5 Nf3 Nc6 d4': 'exd4', 'e4 e5 Nc3': 'Nf6', 'e4 e5 Bc4': 'Nf6' },
  },
  {
    id: 'caro-kann', color: 'b', group: VS_E4, name: 'Caro-Kann-Verteidigung', tagline: 'Solide, ohne eingesperrten Läufer',
    idea: 'Mit c6 stützt du den Vorstoß nach d5. Anders als bei Französisch kommt dein Läufer von c8 heraus, bevor du die Bauernkette schließt.',
    against: 'e4',
    setup: [
      { san: 'c6', why: 'Bereitet d5 vor. Wird dort getauscht, nimmst du mit dem c-Bauern zurück.' },
      { san: 'd5', why: 'Greift ins Zentrum und fordert einen Bauern auf e4 heraus.' },
      { san: 'Bf5', why: 'Der wichtigste Zug: Erst kommt der Läufer heraus, dann erst e6.' },
      { san: 'e6', why: 'Festigt d5 und öffnet den zweiten Läufer.' },
      { san: 'Nf6', why: 'Entwickelt den Springer und kontrolliert e4.' },
      { san: 'Nbd7', why: 'Deckt den Springer f6 und lässt den c-Bauern beweglich.' },
      { san: 'Be7', why: 'Macht die Rochade frei.' },
      { san: 'O-O', why: 'Sicherer König und eine Stellung ohne Schwächen.' },
    ],
    steer: { e4: 'c6', 'e4 c6 d4': 'd5', 'e4 c6 Nf3': 'd5', 'e4 c6 Nc3': 'd5', 'e4 c6 d4 d5 e5': 'Bf5', 'e4 c6 d4 d5 Nc3': 'dxe4', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4': 'Bf5', 'e4 c6 d4 d5 exd5': 'cxd5', 'e4 c6 Bc4': 'd5' },
  },
  {
    id: 'skandinavisch', color: 'b', group: VS_E4, name: 'Skandinavische Verteidigung', tagline: 'Sofort das Zentrum angreifen',
    idea: 'Du forderst e4 im ersten Zug heraus. Deine Dame kommt früh ins Spiel und findet auf a5 einen sicheren Platz.',
    against: 'e4', setupStart: ['e4'],
    setup: [
      { san: 'd5', reply: 'exd5', why: 'Greift e4 sofort an. Hier gehören zwei weiße Züge dazu, denn die Eröffnung beginnt mit diesem Tausch.' },
      { san: 'Qxd5', reply: 'Nc3', why: 'Nimmt zurück. Weiß greift die Dame gleich an, darauf bist du vorbereitet.' },
      { san: 'Qa5', why: 'Hier steht die Dame sicher und hält den Springer c3 im Blick.' },
      { san: 'Nf6', why: 'Entwickelt und kontrolliert d5 und e4.' },
      { san: 'c6', why: 'Gibt der Dame einen Rückweg und deckt d5.' },
      { san: 'Bf5', why: 'Der Läufer kommt heraus, bevor e6 ihn einsperrt.' },
      { san: 'e6', why: 'Schließt die Kette und öffnet den zweiten Läufer.' },
      { san: 'Nbd7', why: 'Die letzte Leichtfigur am Damenflügel. Danach folgen Läufer und Rochade.' },
    ],
    steer: { e4: 'd5', 'e4 d5 exd5': 'Qxd5', 'e4 d5 exd5 Qxd5 Nc3': 'Qa5', 'e4 d5 e5': 'Bf5' },
  },
  {
    id: 'franzoesisch', color: 'b', group: VS_E4, name: 'Französische Verteidigung', tagline: 'Feste Kette, starker Konter',
    idea: 'Du baust mit e6 und d5 eine feste Kette und greifst das weiße Zentrum dann mit c5 von der Seite an.',
    against: 'e4',
    setup: [
      { san: 'e6', why: 'Bereitet d5 vor und öffnet den Läufer f8.' },
      { san: 'd5', why: 'Stellt sich dem weißen Zentrum entgegen.' },
      { san: 'c5', why: 'Der typische Hebel: Er greift d4 an, das Fundament der weißen Stellung.' },
      { san: 'Nc6', why: 'Erhöht den Druck auf d4.' },
      { san: 'Nf6', why: 'Entwickelt den zweiten Springer und kontrolliert e4.' },
      { san: 'Be7', why: 'Macht die Rochade frei.' },
      { san: 'O-O', why: 'Der König steht sicher.' },
      { san: 'b6', why: 'Löst das Problem dieser Eröffnung: Der Läufer c8 kommt über b7 ins Spiel.' },
    ],
    steer: { e4: 'e6', 'e4 e6 d4': 'd5', 'e4 e6 Nf3': 'd5', 'e4 e6 Nc3': 'd5', 'e4 e6 d4 d5 e5': 'c5', 'e4 e6 d4 d5 exd5': 'exd5', 'e4 e6 d4 d5 Nc3': 'Nf6' },
  },
  {
    id: 'sizilianisch', color: 'b', group: VS_E4, name: 'Sizilianisch, Drachenvariante', tagline: 'Auf Angriff spielen',
    idea: 'Mit c5 kämpfst du von der Seite um d4. Der Läufer auf g7, der Drache, schaut quer über das ganze Brett.',
    against: 'e4',
    setup: [
      { san: 'c5', why: 'Kontrolliert d4, ohne die Stellung symmetrisch zu machen.' },
      { san: 'd6', why: 'Nimmt Weiß das Feld e5 und öffnet den Läufer c8.' },
      { san: 'Nf6', why: 'Entwickelt und greift einen Bauern auf e4 an.' },
      { san: 'g6', why: 'Macht das Feld g7 für den Läufer frei.' },
      { san: 'Bg7', why: 'Der Drachenläufer. Er drückt auf d4 und bis nach b2.' },
      { san: 'O-O', why: 'Hinter dem Läufer steht der König gut.' },
      { san: 'Nc6', why: 'Noch mehr Druck auf d4.' },
      { san: 'Bd7', why: 'Verbindet die Figuren und macht dem Turm die c-Linie frei.' },
    ],
    steer: { e4: 'c5', 'e4 c5 Nf3': 'd6', 'e4 c5 Nf3 d6 d4': 'cxd4', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4': 'Nf6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3': 'g6' },
  },
  {
    id: 'abgelehnt', color: 'b', group: VS_D4, name: 'Abgelehntes Damengambit', tagline: 'Der zuverlässige Klassiker',
    idea: 'Du hältst d5 mit e6 fest, entwickelst ruhig und rochierst früh. Eine Stellung ohne Schwächen.',
    against: 'd4',
    setup: [
      { san: 'd5', why: 'Nimmt sich denselben Platz im Zentrum wie Weiß.' },
      { san: 'e6', why: 'Hält d5 fest, auch wenn Weiß mit c4 angreift.' },
      { san: 'Nf6', why: 'Entwickelt und kontrolliert e4.' },
      { san: 'Be7', why: 'Hebt eine Fesselung auf g5 auf und macht die Rochade frei.' },
      { san: 'O-O', why: 'Der König steht sicher.' },
      { san: 'Nbd7', why: 'Deckt f6 und bereitet den Vorstoß c5 vor.' },
      { san: 'b6', why: 'Macht das Feld b7 frei.' },
      { san: 'Bb7', why: 'So kommt auch der sonst eingesperrte Läufer auf eine lange Diagonale.' },
    ],
    steer: { d4: 'd5', 'd4 d5 c4': 'e6', 'd4 d5 c4 e6 Nc3': 'Nf6', 'd4 d5 Nf3': 'Nf6', 'd4 d5 Bf4': 'Nf6' },
  },
  {
    id: 'slawisch', color: 'b', group: VS_D4, name: 'Slawische Verteidigung', tagline: 'Wie Caro-Kann, nur gegen d4',
    idea: 'Du deckst d5 mit c6 statt mit e6. So bleibt der Weg für den Läufer c8 offen.',
    against: 'd4',
    setup: [
      { san: 'd5', why: 'Besetzt das Zentrum.' },
      { san: 'c6', why: 'Stützt d5, ohne den Läufer einzusperren.' },
      { san: 'Nf6', why: 'Entwickelt und kontrolliert e4.' },
      { san: 'Bf5', why: 'Der Läufer kommt heraus, bevor die Kette mit e6 zugeht.' },
      { san: 'e6', why: 'Festigt d5 und öffnet den zweiten Läufer.' },
      { san: 'Nbd7', why: 'Deckt f6 und lässt den c-Bauern beweglich.' },
      { san: 'Bd6', why: 'Ein aktives Feld, der Läufer zielt auf h2.' },
      { san: 'O-O', why: 'Der König steht sicher, der Aufbau ist fertig.' },
    ],
    steer: { d4: 'd5', 'd4 d5 c4': 'c6', 'd4 d5 Nf3': 'Nf6', 'd4 d5 Bf4': 'Nf6' },
  },
  {
    id: 'koenigsindisch', color: 'b', group: VS_D4, name: 'Königsindische Verteidigung', tagline: 'Erst sichern, dann angreifen',
    idea: 'Du überlässt Weiß zuerst das Zentrum, bringst den König in Sicherheit und schlägst dann mit e5 zurück.',
    against: 'd4',
    setup: [
      { san: 'Nf6', why: 'Entwickelt und verhindert, dass Weiß sofort e4 spielt.' },
      { san: 'g6', why: 'Macht g7 für den Läufer frei.' },
      { san: 'Bg7', why: 'Der Läufer schaut über die lange Diagonale ins Zentrum.' },
      { san: 'd6', why: 'Hält das Feld e5 und verhindert, dass ein weißer Bauer den Springer vertreibt.' },
      { san: 'O-O', why: 'Der König steht hinter dem Läufer sicher.' },
      { san: 'e5', why: 'Der Gegenschlag im Zentrum, für den du alles vorbereitet hast.' },
      { san: 'Nc6', why: 'Drückt zusätzlich auf d4.' },
    ],
    steer: { d4: 'Nf6', 'd4 Nf6 c4': 'g6', 'd4 Nf6 Nf3': 'g6', 'd4 Nf6 Bf4': 'g6', 'd4 Nf6 Nc3': 'd5', 'd4 Nf6 c4 g6 Nc3': 'Bg7', 'd4 Nf6 c4 g6 Nc3 Bg7 e4': 'd6' },
  },
]

export const openingById = (id: string) => OPENINGS.find((o) => o.id === id)

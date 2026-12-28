import { texts } from '../data/texts'

export interface OrderItem {
  id: string
  label: string
  tile: number
}

export const orders: Record<'entry' | 'terminal', readonly OrderItem[]> = {
  entry: [
    { id: 'fat', label: texts.cards.fat, tile: 0 },
    { id: 'protein', label: texts.cards.protein, tile: 1 },
    { id: 'carbs', label: texts.cards.carbs, tile: 2 },
  ],
  terminal: [
    { id: 'floor', label: texts.cards.floor, tile: 0 },
    { id: 'plank', label: texts.cards.plank, tile: 1 },
    { id: 'press', label: texts.cards.press, tile: 2 },
    { id: 'rise', label: texts.cards.rise, tile: 5 },
    { id: 'return', label: texts.cards.return, tile: 3 },
    { id: 'jump', label: texts.cards.jump, tile: 4 },
  ],
}

export type OrderKind = keyof typeof orders

export function shuffledOrder(kind: OrderKind) {
  const ids = orders[kind].map(item => item.id)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const id = ids[i]!
    ids[i] = ids[j]!
    ids[j] = id
  }
  if (ids.every((id, index) => id === orders[kind][index]!.id)) ids.push(ids.shift()!)
  return ids
}

export const startingRings = [2, 1, 3] as const

export const treats = [
  { id: 'fish', label: texts.cards.fish, reply: texts.status.fish, x: 32, y: 29 },
  { id: 'cheese', label: texts.cards.cheese, reply: texts.status.cheese, x: 67, y: 29 },
  { id: 'cookie', label: texts.cards.cookie, reply: texts.room.cookie, x: 31.5, y: 66.5 },
  { id: 'cake', label: texts.cards.cake, reply: texts.room.syrnik, x: 67, y: 66.5 },
] as const
export type TreatId = typeof treats[number]['id']

export const stars = [
  { x: 12, y: 34 }, { x: 28, y: 66 }, { x: 48, y: 37 }, { x: 66, y: 62 }, { x: 87, y: 24 },
] as const

export const bells = [
  { id: 1, hz: 415.3047, height: texts.ui.bellHeights[0], color: '#b6e4dc' },
  { id: 2, hz: 466.1638, height: texts.ui.bellHeights[1], color: '#f5bb7c' },
  { id: 3, hz: 523.2511, height: texts.ui.bellHeights[2], color: '#d8b8fb' },
  { id: 4, hz: 622.2540, height: texts.ui.bellHeights[3], color: '#f0abba' },
] as const
export type BellId = typeof bells[number]['id']

// College Songs (Waite, 1887), printed p. 70, first two chorus bars of the upper vocal staff.
// A-flat major: C5 x6, C5 E-flat5 A-flat4 B-flat4 C5, then an eighth rest.
export const bellPhrase: ReadonlyArray<{ id: BellId; beats: number }> = [
  { id: 3, beats: .5 }, { id: 3, beats: .5 }, { id: 3, beats: 1 },
  { id: 3, beats: .5 }, { id: 3, beats: .5 }, { id: 3, beats: 1 },
  { id: 3, beats: .5 }, { id: 4, beats: .5 }, { id: 1, beats: .75 },
  { id: 2, beats: .25 }, { id: 3, beats: 1.5 },
]

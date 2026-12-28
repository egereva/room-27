import { texts } from '../data/texts'
import standingFrame from '../assets/burpee/01-standing-start.png?url'
import crouchFrame from '../assets/burpee/02-crouch-hands-down.png?url'
import plankFrame from '../assets/burpee/03-high-plank.png?url'
import pressFrame from '../assets/burpee/04-push-up-lowered.png?url'
import returnFrame from '../assets/burpee/05-feet-forward-crouch.png?url'
import jumpFrame from '../assets/burpee/06-jump-up.png?url'

export type OrderItem = {
  id: string
  label: string
} & ({ tile: number } | { image: string })

export const orders: Record<'entry' | 'terminal', readonly OrderItem[]> = {
  entry: [
    { id: 'fat', label: texts.cards.fat, tile: 0 },
    { id: 'protein', label: texts.cards.protein, tile: 1 },
    { id: 'carbs', label: texts.cards.carbs, tile: 2 },
  ],
  terminal: [
    { id: 'standing', label: texts.cards.standing, image: standingFrame },
    { id: 'floor', label: texts.cards.floor, image: crouchFrame },
    { id: 'plank', label: texts.cards.plank, image: plankFrame },
    { id: 'press', label: texts.cards.press, image: pressFrame },
    { id: 'return', label: texts.cards.return, image: returnFrame },
    { id: 'jump', label: texts.cards.jump, image: jumpFrame },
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

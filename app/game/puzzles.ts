export interface OrderItem {
  id: string
  label: string
  tile: number
  share?: string
}

export const orders: Record<'entry' | 'terminal', readonly OrderItem[]> = {
  entry: [
    { id: 'fat', label: 'Жиры', share: '20%', tile: 0 },
    { id: 'protein', label: 'Белки', share: '30%', tile: 1 },
    { id: 'carbs', label: 'Углеводы', share: '50%', tile: 2 },
  ],
  terminal: [
    { id: 'floor', label: 'Дед Мороз в приседе, ладони на полу', tile: 0 },
    { id: 'plank', label: 'Дед Мороз в высоком упоре', tile: 1 },
    { id: 'press', label: 'Дед Мороз у пола на согнутых руках', tile: 2 },
    { id: 'return', label: 'Дед Мороз подтягивает ноги к рукам', tile: 3 },
    { id: 'jump', label: 'Дед Мороз в прыжке', tile: 4 },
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
  { id: 'fish', label: 'Рыба', reply: 'Ну… банально', x: 32, y: 29 },
  { id: 'cheese', label: 'Сыр', reply: 'Почти… но нет', x: 67, y: 29 },
  { id: 'cookie', label: 'Печенье', reply: 'Не угадала', x: 31.5, y: 66.5 },
  { id: 'cake', label: 'Сырничек', reply: 'Сырничек!', x: 67, y: 66.5 },
] as const
export type TreatId = typeof treats[number]['id']

export const stars = [
  { x: 12, y: 34 }, { x: 28, y: 66 }, { x: 48, y: 37 }, { x: 66, y: 62 }, { x: 87, y: 24 },
] as const

export const bells = [
  { id: 1, hz: 415.3047, height: 'Низкий', color: '#b6e4dc' },
  { id: 2, hz: 466.1638, height: 'Средний низкий', color: '#f5bb7c' },
  { id: 3, hz: 523.2511, height: 'Средний высокий', color: '#d8b8fb' },
  { id: 4, hz: 622.2540, height: 'Высокий', color: '#f0abba' },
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

export const plateSectors = ['protein', 'fat', 'carbs'] as const
type Macro = typeof plateSectors[number]
export type PlateShares = Record<Macro, number>
export const minimumShare = 12

function isMacro(value: string | undefined): value is Macro {
  return plateSectors.some(id => id === value)
}

export function sharesForOrder(order: readonly string[]): PlateShares {
  const [first, second] = order
  if (!isMacro(first)) return { protein: 33, fat: 33, carbs: 34 }
  const shares: PlateShares = { protein: 42, fat: 42, carbs: 42 }
  shares[first] = 16
  if (isMacro(second) && first !== second) {
    shares[second] = 28
    const largest = plateSectors.find(id => id !== first && id !== second)!
    shares[largest] = 56
  }
  return shares
}

export function orderByShare(shares: PlateShares): Macro[] {
  const ranked = [...plateSectors].sort((a, b) => shares[a] - shares[b])
  const tied = ranked.findIndex((id, index) => {
    const next = ranked[index + 1]
    return next !== undefined && shares[id] === shares[next]
  })
  return tied === -1 ? ranked : ranked.slice(0, tied)
}

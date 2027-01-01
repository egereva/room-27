import { bellPhrase, orders, stars, startingRings, treats } from './puzzles'
import type { TreatId } from './puzzles'
import { minimumShare, plateSectors } from './plate'
import type { PlateShares } from './plate'
import type { FragmentId } from './scenes'
import { playthroughIdPattern } from './demoNotifications'

const progressKey = 'room27:progress:v1'
const qaProgressKey = 'room27:qa-progress:v1'
export const steps = ['intro', 'street', 'street-open', 'reception', 'reception-awake', 'key', 'corridor', 'corridor-open', 'room', 'atlas', 'note', 'safe', 'safe-open', 'personal', 'pass-open', 'bells', 'reveal'] as const
export type Step = typeof steps[number]
const readableCopy = ['intro', 'note', 'gift'] as const
export type ReadableCopy = typeof readableCopy[number]
export type StoryCopy = Exclude<ReadableCopy, 'note'>

export const fragmentSteps: Record<FragmentId, Step> = { entry: 'street-open', terminal: 'key', lock: 'corridor-open', atlas: 'note' }

export interface Progress {
  version: 4
  playthroughId?: string
  reward: FragmentId | null
  step: Step
  order: string[]
  layout: string[]
  plateShares?: PlateShares
  rings: [number, number, number]
  tried: TreatId[]
  starCount: number
  bellCount: number
  heardPhrase: boolean
  giftOpened: boolean
  downloadStarted: boolean
  giftIssueId?: string
  giftSearchDone?: boolean
  certificateOpen?: boolean
  certificateAcknowledgementUntil?: number
  readCopy: ReadableCopy[]
  readStory: Partial<Record<StoryCopy, string>>
}

function newPlaythroughId() {
  const random = globalThis.crypto
  if (typeof random?.randomUUID === 'function') return random.randomUUID()
  if (!random?.getRandomValues) return undefined
  const bytes = random.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 15) | 64
  bytes[8] = (bytes[8]! & 63) | 128
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function newProgress(): Progress {
  return { version: 4, playthroughId: newPlaythroughId(), reward: null, step: 'intro', order: [], layout: [], rings: [...startingRings], tried: [], starCount: 0, bellCount: 0, heardPhrase: false, giftOpened: false, downloadStarted: false, readCopy: [], readStory: {} }
}

const isTreat = (value: unknown): value is TreatId => treats.some(treat => treat.id === value)

function boundedCount(value: unknown, limit: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= limit ? value : 0
}

function validPlateShares(value: PlateShares | undefined): value is PlateShares {
  if (!value) return false
  const shares = plateSectors.map(id => value[id])
  const tolerance = 1e-10
  return shares.every(share => Number.isFinite(share) && share >= minimumShare - tolerance)
    && Math.abs(shares.reduce((total, share) => total + share, 0) - 1) < tolerance
}

export function readProgress(qa = false, personalKey?: string): Progress {
  const defaults = newProgress()
  try {
    const saved: unknown = JSON.parse((qa ? sessionStorage.getItem(qaProgressKey) : localStorage.getItem(personalKey ?? progressKey)) ?? 'null')
    if (!saved || typeof saved !== 'object' || !('step' in saved) || !steps.some(step => step === saved.step)) return defaults
    const data = saved as Partial<Progress> & { version?: number }
    let step = saved.step as Step
    const version = 'version' in saved ? saved.version : undefined
    if (version !== 4 && version !== 3) {
      if (version === 2) {
        if (step === 'safe') step = 'note'
        if (step === 'personal') step = 'safe-open'
        if (!['intro', 'street', 'street-open', 'reception', 'key', 'corridor', 'corridor-open', 'room', 'atlas', 'note', 'safe-open', 'bells', 'reveal'].includes(step)) return defaults
      } else {
        const early: Step[] = ['intro', 'street', 'reception', 'key', 'corridor']
        const later: Step[] = ['room', 'personal', 'reveal']
        return { ...defaults, step: early.includes(step) ? step : later.includes(step) ? 'room' : 'intro' }
      }
    }

    if (step === 'bells' && data.heardPhrase === true && data.bellCount === bellPhrase.length) step = 'reveal'
    const choices = step === 'street' ? orders.entry : step === 'reception-awake' ? orders.terminal : []
    const validatedOrder = (value: unknown) => Array.isArray(value)
      ? [...new Set(value.filter(id => choices.some(item => item.id === id)))] : []
    const savedLayout = Array.isArray(data.layout) ? data.layout : []
    const oldBurpee = step === 'reception-awake' && !savedLayout.includes('standing')
      && (savedLayout.includes('rise') || savedLayout.length === 5)
    const layout = validatedOrder(oldBurpee ? savedLayout.map(id => id === 'rise' ? 'standing' : id) : savedLayout)
    const order = validatedOrder(data.order)
    // Keep an old attempt's picks usable when the new starting pose comes before its first pick.
    if (oldBurpee && order[0] === 'floor' && !order.includes('standing')) order.unshift('standing')
    const needsShuffle = layout.length !== choices.length
      || (oldBurpee && choices.every((item, index) => item.id === layout[index]))
    const currentLayout = version === 4 || version === 3
    const validRings = currentLayout && step === 'corridor' && Array.isArray(data.rings) && data.rings.length === 3
      && data.rings.every(value => Number.isInteger(value) && value >= 0 && value <= 3) && data.rings.some(value => value !== 0)
    const giftIssueId = personalKey && step === 'reveal' && data.giftOpened === true
      && typeof data.giftIssueId === 'string' && playthroughIdPattern.test(data.giftIssueId) ? data.giftIssueId : undefined
    return {
      ...defaults, step,
      playthroughId: typeof data.playthroughId === 'string' && playthroughIdPattern.test(data.playthroughId) ? data.playthroughId : defaults.playthroughId,
      reward: version === 4 && data.reward && fragmentSteps[data.reward] === step ? data.reward : null,
      order: currentLayout ? order : [],
      layout: currentLayout && !needsShuffle ? layout : [],
      plateShares: version === 4 && step === 'street' && validPlateShares(data.plateShares) ? data.plateShares : undefined,
      rings: validRings ? [...data.rings!] : defaults.rings,
      tried: step === 'room' && Array.isArray(data.tried) ? [...new Set(data.tried.filter(isTreat))] : [],
      starCount: step === 'atlas' ? boundedCount(data.starCount, stars.length) : 0,
      bellCount: step === 'bells' && version === 4 && data.heardPhrase === true ? boundedCount(data.bellCount, bellPhrase.length - 1) : 0,
      heardPhrase: step === 'bells' && data.heardPhrase === true,
      giftOpened: step === 'reveal' && data.giftOpened === true,
      downloadStarted: step === 'reveal' && data.giftOpened === true && data.downloadStarted === true,
      giftIssueId,
      giftSearchDone: data.giftSearchDone === true && (personalKey ? !!giftIssueId
        : !qa && step === 'reveal' && data.giftOpened === true),
      certificateOpen: step === 'reveal' && data.giftOpened === true && data.certificateOpen === true,
      certificateAcknowledgementUntil: Number.isFinite(data.certificateAcknowledgementUntil) ? data.certificateAcknowledgementUntil : undefined,
      readCopy: Array.isArray(data.readCopy) ? readableCopy.filter(id => data.readCopy!.includes(id)) : [],
      readStory: {
        intro: typeof data.readStory?.intro === 'string' ? data.readStory.intro : undefined,
        gift: typeof data.readStory?.gift === 'string' ? data.readStory.gift : undefined,
      },
    }
  } catch {
    return defaults
  }
}

export function saveProgress(progress: Progress, qa = false, personalKey?: string) {
  try {
    if (qa) sessionStorage.setItem(qaProgressKey, JSON.stringify(progress))
    else localStorage.setItem(personalKey ?? progressKey, JSON.stringify(progress))
  } catch {
    // The current playthrough still works when browser storage is unavailable.
  }
}

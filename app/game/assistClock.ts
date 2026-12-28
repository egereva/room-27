import { onBeforeUnmount, onMounted, reactive, watch } from 'vue'

export const ASSIST_DELAY_MS = 40_000
const storageKey = 'room27:assist-time:v1'
const puzzleIds = ['entry', 'terminal', 'lock', 'atlas', 'personal', 'bells'] as const
export type AssistPuzzle = typeof puzzleIds[number]

export function useAssistClock(activePuzzle: () => AssistPuzzle | null) {
  const elapsed = reactive<Partial<Record<AssistPuzzle, number>>>({})
  let running: { puzzle: AssistPuzzle; since: number } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let mounted = false
  let pageAway = false

  function isReady(puzzle: AssistPuzzle | null) {
    return puzzle !== null && (elapsed[puzzle] ?? 0) >= ASSIST_DELAY_MS
  }

  function pause() {
    clearTimeout(timer)
    timer = undefined
    if (!running) return
    const { puzzle, since } = running
    elapsed[puzzle] = Math.min(ASSIST_DELAY_MS, (elapsed[puzzle] ?? 0) + performance.now() - since)
    running = undefined
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(elapsed))
    } catch {
      // The clock still works while the page is open if storage is unavailable.
    }
  }

  function sync() {
    pause()
    if (!mounted || pageAway || document.hidden) return
    const puzzle = activePuzzle()
    if (!puzzle || isReady(puzzle)) return
    running = { puzzle, since: performance.now() }
    timer = setTimeout(sync, Math.ceil(ASSIST_DELAY_MS - (elapsed[puzzle] ?? 0)))
  }

  function pageHide() {
    pageAway = true
    pause()
  }

  function pageShow() {
    pageAway = false
    sync()
  }

  function reset() {
    pause()
    for (const puzzle of puzzleIds) delete elapsed[puzzle]
    try { sessionStorage.removeItem(storageKey) } catch { /* Storage is optional. */ }
    sync()
  }

  watch(activePuzzle, sync, { flush: 'sync' })
  onMounted(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}')
      for (const puzzle of puzzleIds) {
        const time: unknown = saved?.[puzzle]
        if (typeof time === 'number' && Number.isFinite(time) && time >= 0) elapsed[puzzle] = Math.min(time, ASSIST_DELAY_MS)
      }
    } catch {
      // A fresh tab starts with independent timers.
    }
    mounted = true
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', pageHide)
    window.addEventListener('pageshow', pageShow)
    sync()
  })

  onBeforeUnmount(() => {
    mounted = false
    pause()
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('pagehide', pageHide)
    window.removeEventListener('pageshow', pageShow)
  })

  return { isReady, reset }
}

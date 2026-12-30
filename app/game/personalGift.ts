import { playthroughIdPattern } from './demoNotifications'
import { fileFromPdf } from './gift'

const fragmentKey = 'room27-gift'
const accessKey = 'room27:personal-access:v1'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
const maxAttempts = 4
type Access = { session: string; expiresAt: number; inviteId: string }
type Pending = { id: string; attempts: number; nextAt: number }

function isAccess(value: unknown): value is Access {
  if (!value || typeof value !== 'object') return false
  const { session, expiresAt, inviteId } = value as Access
  return typeof session === 'string' && tokenPattern.test(session)
    && Number.isSafeInteger(expiresAt) && typeof inviteId === 'string' && playthroughIdPattern.test(inviteId)
}

export function personalGift(endpoint: string) {
  let invitation: string | undefined
  let access: Access | undefined
  let exchanging: Promise<Access> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let queueInMemory = false
  const sending = new Set<string>()
  let pending: Pending[] = []

  function store() {
    try {
      if (invitation) sessionStorage.setItem(accessKey, JSON.stringify({ invitation, access }))
      else sessionStorage.removeItem(accessKey)
      return true
    } catch { return false }
  }

  function remember(url: URL) {
    const fragment = new URLSearchParams(url.hash.slice(1))
    const values = fragment.getAll(fragmentKey)
    const [credential] = values
    if (values.length !== 1 || !credential || !tokenPattern.test(credential)) return false
    invitation = credential
    access = undefined
    const current = new URL(location.href)
    const currentFragment = new URLSearchParams(current.hash.slice(1))
    current.searchParams.set('gift', '1')
    current.searchParams.delete('qa')
    current.searchParams.delete('dev')
    if (store()) currentFragment.delete(fragmentKey)
    else currentFragment.set(fragmentKey, credential)
    current.hash = currentFragment.toString()
    try { history.replaceState(history.state, '', current) } catch { /* Continue with the in-memory invitation. */ }
    return true
  }

  function paste(value: string) {
    try {
      const url = new URL(value.trim())
      return url.origin === location.origin && url.pathname === location.pathname && remember(url)
    } catch { return false }
  }

  function initialize() {
    const url = new URL(location.href)
    const fragment = new URLSearchParams(url.hash.slice(1))
    if (fragment.has(fragmentKey)) {
      remember(url)
      return true
    }
    if (url.searchParams.get('gift') !== '1') return false
    try {
      const saved = JSON.parse(sessionStorage.getItem(accessKey) ?? 'null')
      if (typeof saved?.invitation === 'string' && tokenPattern.test(saved.invitation)) {
        invitation = saved.invitation
        if (isAccess(saved.access)) access = saved.access
      }
    } catch { /* The original invitation can still be pasted. */ }
    return true
  }

  async function request(path: string, credential: string, body?: { playthroughId: string }, signal?: AbortSignal) {
    const url = new URL(`../gift/${path}`, endpoint)
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('Invalid gift endpoint')
    const headers: Record<string, string> = { Authorization: `Bearer ${credential}` }
    if (body) headers['Content-Type'] = 'application/json'
    const controller = signal ? undefined : new AbortController()
    const timeout = controller ? setTimeout(() => controller.abort(), 12000) : undefined
    try {
      return await fetch(url, {
        method: body || path === 'access' ? 'POST' : 'GET',
        headers,
        body: body && JSON.stringify(body),
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        keepalive: path === 'confirm',
        signal: signal ?? controller?.signal,
      })
    } finally {
      clearTimeout(timeout)
    }
  }

  function session() {
    if (access && access.expiresAt > Date.now()) return Promise.resolve(access)
    if (!invitation) return Promise.reject(new Error('Invitation required'))
    if (!exchanging) {
      exchanging = request('access', invitation).then(async response => {
        if (!response.ok) throw new Error('Invitation unavailable')
        const detail: unknown = await response.json()
        if (!isAccess(detail) || detail.expiresAt <= Date.now()) throw new Error('Invalid gift session')
        if (access && access.inviteId !== detail.inviteId) throw new Error('Invitation changed')
        access = detail
        store()
        return detail
      }).finally(() => { exchanging = undefined })
    }
    return exchanging
  }

  async function authorized(path: string, body?: { playthroughId: string }, signal?: AbortSignal) {
    const current = await session()
    let response = await request(path, current.session, body, signal)
    if (response.status === 401 && !signal?.aborted) {
      if (access === current) access = { ...current, expiresAt: 0 }
      const renewed = await session()
      response = await request(path, renewed.session, body, signal)
    }
    return response
  }

  async function prepare(runId: string, signal: AbortSignal) {
    const grant = await authorized('issue', { playthroughId: runId }, signal)
    if (!grant.ok) throw new Error('Gift unavailable')
    const { playthroughId } = await grant.json()
    if (typeof playthroughId !== 'string' || !playthroughIdPattern.test(playthroughId)) throw new Error('Invalid gift issue')
    const [pdf, png] = await Promise.all([
      authorized(`${playthroughId}/certificate`, undefined, signal),
      authorized(`${playthroughId}/preview`, undefined, signal),
    ])
    if (!pdf.ok || !png.ok || pdf.headers.get('Content-Type') !== 'application/pdf'
      || png.headers.get('Content-Type') !== 'image/png') throw new Error('Gift materials unavailable')
    const [file, preview] = await Promise.all([
      pdf.blob().then(blob => fileFromPdf(blob, 'ROOM27-CERTIFICATE.pdf')),
      png.blob(),
    ])
    if (!preview.size) throw new Error('Gift preview unavailable')
    return { playthroughId, file, preview }
  }

  function queueKey() {
    return `room27:gift-notifications:v1:${access?.inviteId}`
  }

  function loadQueue() {
    if (queueInMemory) return
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(queueKey()) ?? '[]')
      if (Array.isArray(saved)) pending = saved.filter(item => typeof item?.id === 'string'
        && playthroughIdPattern.test(item.id) && Number.isInteger(item.attempts) && item.attempts >= 0
        && item.attempts < maxAttempts && Number.isSafeInteger(item.nextAt))
    } catch { /* The active tab can still retry. */ }
  }

  function record(id: string, event?: Pending) {
    loadQueue()
    pending = pending.filter(item => item.id !== id)
    if (event) pending.push(event)
    try { localStorage.setItem(queueKey(), JSON.stringify(pending)) } catch { queueInMemory = true }
  }

  async function send(event: Pending) {
    sending.add(event.id)
    const attempts = event.attempts + 1
    const next = { id: event.id, attempts, nextAt: Date.now() + 15000 * attempts }
    record(event.id, attempts < maxAttempts ? next : undefined)
    try {
      const response = await authorized('confirm', { playthroughId: event.id })
      const result = await response.json().catch(() => undefined)
      const terminal = response.ok || result?.status === 'rejected' || result?.status === 'uncertain'
        || (response.status < 500 && response.status !== 429)
      if (terminal) record(event.id)
      else if (response.status === 429 && attempts < maxAttempts) {
        const delay = Math.min(60, Number(response.headers.get('Retry-After')) || 60)
        record(event.id, { ...next, nextAt: Math.max(next.nextAt, Date.now() + delay * 1000) })
      }
    } catch { /* Retrying the same issue is safe even if the response was lost. */ }
    finally {
      sending.delete(event.id)
      resume()
    }
  }

  function resume() {
    clearTimeout(retryTimer)
    if (stopped || !access || !navigator.onLine) return
    loadQueue()
    const now = Date.now()
    let nextAt = Infinity
    for (const event of pending) {
      if (sending.has(event.id)) continue
      if (event.nextAt <= now) void send(event)
      else nextAt = Math.min(nextAt, event.nextAt)
    }
    if (Number.isFinite(nextAt)) retryTimer = setTimeout(resume, Math.min(nextAt - now, 60000))
  }

  function confirm(id: string) {
    loadQueue()
    if (!sending.has(id) && !pending.some(event => event.id === id)) record(id, { id, attempts: 0, nextAt: Date.now() })
    resume()
  }

  function stop() {
    stopped = true
    clearTimeout(retryTimer)
  }

  return { initialize, paste, session, prepare, confirm, resume, stop }
}

import { playthroughIdPattern } from './demoNotifications'
import { fileFromPdf } from './gift'

const fragmentKey = 'room27-gift'
const accessKey = 'room27:personal-access:v1'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
type Access = { session: string; expiresAt: number; inviteId: string }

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

  async function prepare(runId: string, signal: AbortSignal, onGranted: () => void, decodePreview: (blob: Blob) => Promise<void>) {
    const grant = await authorized('issue', { playthroughId: runId }, signal)
    if (!grant.ok) throw new Error('Gift unavailable')
    const { playthroughId, received } = await grant.json()
    if (typeof playthroughId !== 'string' || !playthroughIdPattern.test(playthroughId)) throw new Error('Invalid gift issue')
    if (received === true) return { playthroughId, received: true } as const
    if (signal.aborted) throw new DOMException('Canceled', 'AbortError')
    onGranted()

    // Settle an error or an already received gift even when the other fetch stalls.
    const gone = new Error('Gift already received')
    async function asset(path: string, mime: string) {
      const response = await authorized(`${playthroughId}/${path}`, undefined, signal)
      if (response.status === 410) throw gone
      if (!response.ok || response.headers.get('Content-Type') !== mime) throw new Error('Gift materials unavailable')
      return response.blob()
    }
    try {
      const [file] = await Promise.all([
        asset('certificate', 'application/pdf').then(blob => fileFromPdf(blob, 'ROOM27-CERTIFICATE.pdf')),
        asset('preview', 'image/png').then(decodePreview),
      ])
      return { playthroughId, received: false, file } as const
    } catch (error) {
      if (error === gone) return { playthroughId, received: true } as const
      throw error
    }
  }

  async function confirm(id: string) {
    const response = await authorized('confirm', { playthroughId: id })
    const { status } = await response.json()
    if (!response.ok || !['sent', 'confirmed', 'duplicate'].includes(status)) throw new Error('Gift confirmation failed')
  }

  return { initialize, paste, session, prepare, confirm }
}

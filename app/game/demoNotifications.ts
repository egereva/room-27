import { computed, ref } from 'vue'

const fragmentKey = 'room27-test'
const tokenStorageKey = 'room27:notify-test-access:v1'
const eventStorageKey = 'room27:notify-events:v1'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
export const playthroughIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const states = ['sending', 'sent', 'duplicate', 'retry', 'failed', 'uncertain'] as const
const errorCodes = ['missing_authorization', 'unauthorized', 'origin_forbidden', 'rate_limited', 'unavailable',
  'rejected', 'uncertain', 'invalid_confirmation', 'invalid_content_type', 'body_too_large',
  'not_found', 'method_not_allowed', 'network_error', 'request_timeout', 'interrupted', 'invalid_response'] as const
type ErrorCode = typeof errorCodes[number]
type NotificationEvent = { id: string; state: typeof states[number]; http?: number; code?: ErrorCode }

function parseToken(value: string) {
  const trimmed = value.trim()
  if (tokenPattern.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'https:' && url.origin !== location.origin) return undefined
    const [token, ...duplicates] = new URLSearchParams(url.hash.slice(1)).getAll(fragmentKey)
    if (token && !duplicates.length && tokenPattern.test(token)) return token
  } catch { /* Invalid pasted link. */ }
  return undefined
}

function storeToken(token?: string) {
  try {
    if (token) sessionStorage.setItem(tokenStorageKey, token)
    else sessionStorage.removeItem(tokenStorageKey)
  } catch { /* The token is still usable in the current page. */ }
}

export function readDemoNotificationToken() {
  const url = new URL(location.href)
  const fragment = new URLSearchParams(url.hash.slice(1))
  if (fragment.has(fragmentKey)) {
    const [value, ...duplicates] = fragment.getAll(fragmentKey)
    const token = value && !duplicates.length && tokenPattern.test(value) ? value : undefined
    fragment.delete(fragmentKey)
    url.hash = fragment.toString()
    try {
      history.replaceState(history.state, '', url)
    } catch { /* The fragment is never sent as part of the HTTP URL. */ }
    storeToken(token)
    return token
  }

  try {
    const token = sessionStorage.getItem(tokenStorageKey)
    return token && tokenPattern.test(token) ? token : undefined
  } catch {
    return undefined
  }
}

function serviceUrl(endpoint: string) {
  const url = new URL(endpoint)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('Invalid notification URL')
  return url
}

export function demoCertificateUrl(endpoint: string) {
  try {
    return new URL('certificate', serviceUrl(endpoint)).href
  } catch {
    return undefined
  }
}

async function post(url: URL, token: string, body?: { playthroughId: string }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
    if (body) headers['Content-Type'] = 'application/json'
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: body && JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      keepalive: true,
      signal: controller.signal,
    })
    const text = body ? await response.text() : ''
    let status: unknown
    if (text) {
      try { status = JSON.parse(text)?.status } catch { /* The HTTP status is still available. */ }
    }
    return { http: response.status, status }
  } finally {
    clearTimeout(timer)
  }
}

function readEvents(key: string): NotificationEvent[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter(event => typeof event?.id === 'string' && playthroughIdPattern.test(event.id)
      && states.includes(event.state)).map(event => ({
      id: event.id,
      state: event.state === 'sending' ? 'retry' : event.state,
      http: Number.isInteger(event.http) && event.http >= 100 && event.http <= 599 ? event.http : undefined,
      code: event.state === 'sending' ? 'interrupted' : errorCodes.includes(event.code) ? event.code : undefined,
    }))
  } catch {
    return []
  }
}

export function useDemoNotifications(endpoint: string) {
  const token = ref<string>()
  const events = ref<NotificationEvent[]>([])
  let storageKey = eventStorageKey
  const authorized = computed(() => !!token.value)
  const latest = computed(() => events.value.at(-1))
  const retryable = computed(() => events.value.filter(event => event.state === 'retry'))

  function initialize(qa: boolean) {
    storageKey = qa ? `${eventStorageKey}:qa` : eventStorageKey
    token.value = readDemoNotificationToken()
    events.value = readEvents(storageKey)
  }

  function record(event: NotificationEvent) {
    events.value = events.value.filter(previous => previous.id !== event.id
      && (previous.state === 'retry' || previous.state === 'sending')).concat(event)
    try { localStorage.setItem(storageKey, JSON.stringify(events.value)) } catch { /* Retain the current page's events. */ }
  }

  async function checkAccess(pasted?: string) {
    const credential = pasted === undefined ? token.value : parseToken(pasted)
    if (!credential) return false
    try {
      const response = await post(new URL('access', serviceUrl(endpoint)), credential)
      if (response.http !== 204) return false
      token.value = credential
      storeToken(credential)
      return true
    } catch {
      return false
    }
  }

  async function send(id?: string) {
    if (!id || !playthroughIdPattern.test(id)) return
    const previous = events.value.find(event => event.id === id)
    if (previous && previous.state !== 'retry') return
    const credential = token.value
    if (!credential) {
      record({ id, state: 'failed', code: 'missing_authorization' })
      return
    }
    record({ id, state: 'sending' })
    try {
      const { http, status } = await post(serviceUrl(endpoint), credential, { playthroughId: id })
      if (http === 200 && (status === 'sent' || status === 'duplicate')) {
        record({ id, state: status, http })
        return
      }
      const code = errorCodes.find(code => code === status) ?? 'invalid_response'
      const state = code === 'uncertain' ? 'uncertain'
        : code !== 'rejected' && (http === 401 || http === 429 || http >= 500) ? 'retry' : 'failed'
      record({ id, state, http, code })
    } catch (error) {
      const code = error instanceof DOMException && error.name === 'AbortError' ? 'request_timeout' : 'network_error'
      record({ id, state: 'retry', code })
    }
  }

  return { authorized, latest, retryable, initialize, checkAccess, send }
}

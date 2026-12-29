import { computed, ref } from 'vue'

const fragmentKey = 'room27-test'
const tokenStorageKey = 'room27:notify-test-access:v1'
const eventStorageKey = 'room27:notify-events:v1'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
export const playthroughIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const states = ['sending', 'sent', 'duplicate', 'retry', 'failed', 'uncertain', 'no_auth'] as const
const deliveries = ['sent', 'rejected', 'uncertain', 'sending', 'unknown'] as const
const errorCodes = ['missing_authorization', 'unauthorized', 'origin_forbidden', 'rate_limited', 'unavailable',
  'rejected', 'uncertain', 'invalid_confirmation', 'invalid_content_type', 'body_too_large',
  'not_found', 'method_not_allowed', 'network_error', 'request_timeout', 'interrupted', 'invalid_response'] as const
type ErrorCode = typeof errorCodes[number]
type Delivery = typeof deliveries[number]
type NotificationEvent = { id: string; state: typeof states[number]; attempts: number; http?: number; code?: ErrorCode; delivery?: Delivery }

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
    return true
  } catch {
    return false
  }
}

export function readDemoNotificationToken() {
  const url = new URL(location.href)
  const fragment = new URLSearchParams(url.hash.slice(1))
  if (fragment.has(fragmentKey)) {
    const [value, ...duplicates] = fragment.getAll(fragmentKey)
    const token = value && !duplicates.length && tokenPattern.test(value) ? value : undefined
    fragment.delete(fragmentKey)
    url.hash = fragment.toString()
    if (storeToken(token) || !token) {
      try {
        history.replaceState(history.state, '', url)
      } catch { /* The fragment is never sent as part of the HTTP URL. */ }
    }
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
    let data: { status?: unknown; delivery?: unknown } | undefined
    if (text) {
      try { data = JSON.parse(text) } catch { /* The HTTP status is still available. */ }
    }
    return { http: response.status, status: data?.status, delivery: data?.delivery }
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
      attempts: Number.isSafeInteger(event.attempts) && event.attempts >= 0 ? event.attempts
        : event.http || ['sending', 'retry', 'sent', 'duplicate', 'uncertain'].includes(event.state) ? 1 : 0,
      http: Number.isInteger(event.http) && event.http >= 100 && event.http <= 599 ? event.http : undefined,
      code: event.state === 'sending' ? 'interrupted' : errorCodes.includes(event.code) ? event.code : undefined,
      delivery: deliveries.includes(event.delivery) ? event.delivery
        : ['sent', 'uncertain'].includes(event.state) ? event.state : undefined,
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
  const retryable = computed(() => events.value.filter(canRetry))

  function canRetry(event: NotificationEvent) {
    return event.state === 'retry' || event.state === 'no_auth' || event.code === 'missing_authorization'
  }

  function eventFor(id?: string) {
    return events.value.find(event => event.id === id)
  }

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
    if (previous && !canRetry(previous)) return
    const tries = previous?.attempts ?? 0
    const credential = token.value
    if (!credential) {
      record({ id, state: 'no_auth', attempts: tries, code: 'missing_authorization' })
      return
    }
    let attempts = tries
    try {
      const url = serviceUrl(endpoint)
      record({ id, state: 'sending', attempts: ++attempts })
      const { http, status, delivery } = await post(url, credential, { playthroughId: id })
      if (http === 200 && (status === 'sent' || status === 'duplicate')) {
        record({ id, state: status, attempts, http, delivery: status === 'sent' ? 'sent'
          : deliveries.find(value => value === delivery) ?? 'unknown' })
        return
      }
      const code = errorCodes.find(code => code === status) ?? 'invalid_response'
      const state = http === 401 ? 'no_auth' : code === 'uncertain' ? 'uncertain'
        : code !== 'rejected' && (http === 429 || http >= 500) ? 'retry' : 'failed'
      record({ id, state, attempts, http, code, delivery: code === 'rejected' || code === 'uncertain' ? code : undefined })
    } catch (error) {
      const code = error instanceof DOMException && error.name === 'AbortError' ? 'request_timeout' : 'network_error'
      record({ id, state: 'retry', attempts, code })
    }
  }

  function resumeNetwork() {
    if (!authorized.value || !navigator.onLine) return
    for (const event of events.value) {
      if (event.state === 'retry' && ['network_error', 'interrupted', 'request_timeout'].includes(event.code ?? '')) {
        void send(event.id)
      }
    }
  }

  return { authorized, eventFor, retryable, initialize, checkAccess, send, resumeNetwork }
}

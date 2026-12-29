const fragmentKey = 'room27-test'
const tokenStorageKey = 'room27:notify-test-access:v1'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/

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
    } catch {
      return undefined
    }
    try {
      if (token) sessionStorage.setItem(tokenStorageKey, token)
      else sessionStorage.removeItem(tokenStorageKey)
    } catch { /* The fragment still authorizes the current page. */ }
    return token
  }

  try {
    const token = sessionStorage.getItem(tokenStorageKey)
    return token && tokenPattern.test(token) ? token : undefined
  } catch {
    return undefined
  }
}

export async function notifyDemoConfirmation(endpoint: string, token?: string, playthroughId?: string) {
  if (!token || !playthroughId) return
  try {
    const url = new URL(endpoint)
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return
    await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ playthroughId }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      keepalive: true,
    })
  } catch { /* Notification delivery is independent of the finale. */ }
}

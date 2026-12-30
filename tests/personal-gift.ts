import { randomBytes, randomUUID } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export async function mockPersonalGift(page: Page, { final = false } = {}) {
  const invite = randomBytes(32).toString('base64url')
  const inviteId = randomUUID()
  let session = ''
  const issues = new Map<string, string>()
  const confirmations: string[] = []
  const received = new Set<string>()
  const pdf = Buffer.from('%PDF-1.6\nroom27 simulated certificate')
  const preview = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uQAAAAASUVORK5CYII=', 'base64')
  let exchanges = 0
  let unavailable = false
  let failConfirmation = false
  await page.route('**/v1/gift/**', async route => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': new URL(page.url()).origin,
      'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'authorization, content-type',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const [, name, asset] = new URL(request.url()).pathname.split('/').slice(2)
    const credential = await request.headerValue('authorization')
    if (name === 'access' && credential === `Bearer ${invite}`) {
      exchanges++
      session = randomBytes(32).toString('base64url')
      const expiresAt = await page.evaluate(() => Date.now() + 30 * 60_000)
      return route.fulfill({ json: { session, inviteId, expiresAt }, headers })
    }
    if (!session || credential !== `Bearer ${session}`) return route.fulfill({ status: 401, headers })
    if (name === 'issue') {
      if (unavailable) return route.fulfill({ status: 503, headers })
      const { playthroughId: run } = request.postDataJSON()
      const key = final ? 'gift' : run
      const id = issues.get(key) ?? randomUUID()
      issues.set(key, id)
      return route.fulfill({ json: { playthroughId: id, received: received.has(id) }, headers })
    }
    if (name === 'confirm') {
      const { playthroughId } = request.postDataJSON()
      expect([...issues.values()]).toContain(playthroughId)
      confirmations.push(playthroughId)
      const duplicate = received.has(playthroughId)
      received.add(playthroughId)
      if (failConfirmation) {
        failConfirmation = false
        return route.abort('failed')
      }
      return route.fulfill({ json: { status: duplicate ? 'duplicate' : 'sent' }, headers })
    }
    if (!name || ![...issues.values()].includes(name)) return route.fulfill({ status: 404, headers })
    if (final && received.has(name)) return route.fulfill({ status: 410, headers })
    return route.fulfill({
      contentType: asset === 'preview' ? 'image/png' : 'application/pdf',
      body: asset === 'preview' ? preview : pdf,
      headers,
    })
  })
  return {
    fragment: `#room27-gift=${invite}`,
    progressKey: `room27:personal-progress:v1:${inviteId}`,
    issues, confirmations, pdf,
    exchanges: () => exchanges,
    expireSession: () => { session = '' },
    setUnavailable: (value: boolean) => { unavailable = value },
    failNextConfirmation: () => { failConfirmation = true },
  }
}

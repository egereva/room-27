import { randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { texts } from '../app/data/texts'
import { demoAttachment, useBrowserDownload } from './demo-attachment'

const notifyRoute = '**/v1/demo/confirm'
const progressKey = 'room27:progress:v1'

test('тестовая ссылка переживает перезагрузку, а сбой уведомления оставляет финал доступным', async ({ page }) => {
  await useBrowserDownload(page)
  const token = randomBytes(32).toString('base64url')
  const attempts: string[] = []
  let releaseReply!: () => void
  const holdReply = new Promise<void>(resolve => { releaseReply = resolve })
  await page.route(notifyRoute, async route => {
    const request = route.request()
    const origin = await request.headerValue('origin') ?? new URL(page.url()).origin
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'authorization, content-type',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    expect(await request.headerValue('authorization') === `Bearer ${token}`).toBe(true)
    expect(new URL(request.url()).search).toBe('')
    const body = request.postDataJSON()
    expect(Object.keys(body)).toEqual(['playthroughId'])
    attempts.push(body.playthroughId)
    if (attempts.length > 1) return route.abort('failed')
    await holdReply
    return route.fulfill({ status: 503, headers })
  })
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ version: 4, step: 'reveal', giftOpened: true, certificateOpen: true }))
    }
  }, progressKey)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`./#room27-test=${token}`)

  const download = demoAttachment(page)
  const confirm = page.getByRole('button', { name: texts.ui.confirm, exact: true })
  const acknowledgement = page.getByRole('dialog', { name: texts.finale.confirmed, exact: true })
  const finalCard = page.getByRole('dialog', { name: texts.finale.completion, exact: true })
  const savedId = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).playthroughId, progressKey)
  await expect(download).toBeEnabled()
  expect(new URL(page.url()).hash).toBe('')
  expect(await page.evaluate(token => Object.values(localStorage).some(value => value.includes(token)), token)).toBe(false)
  const firstId = await savedId()
  expect(firstId).toMatch(/^[a-f0-9-]{36}$/)
  const received = page.waitForEvent('download')
  await download.click()
  expect((await received).suggestedFilename()).toBe('ROOM27-DEMO.pdf')
  expect(attempts).toEqual([])

  await page.reload()
  await expect(confirm).toBeEnabled()
  expect(await savedId()).toBe(firstId)
  try {
    await confirm.click()
    await expect(acknowledgement).toBeVisible()
    await expect.poll(() => attempts.slice()).toEqual([firstId])
    await expect(finalCard).toBeVisible({ timeout: 5000 })
    const failed = page.waitForResponse(response => response.url().endsWith('/v1/demo/confirm') && response.status() === 503)
    releaseReply()
    await failed
  } finally {
    releaseReply()
  }
  await page.reload()
  await expect(finalCard).toBeVisible()
  expect(attempts).toEqual([firstId])

  await page.getByRole('button', { name: texts.ui.close }).click()
  await page.getByRole('button', { name: texts.finale.openGiftLabel }).click()
  await page.getByRole('button', { name: texts.finale.replay }).click()
  await expect(page.getByRole('button', { name: texts.intro.start })).toBeVisible()
  const secondId = await savedId()
  expect(secondId).toMatch(/^[a-f0-9-]{36}$/)
  expect(secondId).not.toBe(firstId)

  // The full playthrough is covered in room27.spec.ts. Restore its last step here.
  await page.evaluate(key => {
    const progress = JSON.parse(localStorage.getItem(key)!)
    Object.assign(progress, { step: 'reveal', giftOpened: true, certificateOpen: true, downloadStarted: true })
    localStorage.setItem(key, JSON.stringify(progress))
  }, progressKey)
  await page.reload()
  expect(await savedId()).toBe(secondId)
  await confirm.click()
  await expect(acknowledgement).toBeVisible()
  await expect(finalCard).toBeVisible()
  expect(attempts).toEqual([firstId, secondId])
})

test('обычная ссылка завершает игру без запроса уведомления', async ({ page }) => {
  let requests = 0
  await page.route(notifyRoute, route => {
    requests++
    return route.abort()
  })
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      version: 4, step: 'reveal', giftOpened: true, certificateOpen: true, downloadStarted: true,
    }))
  }, progressKey)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.getByRole('button', { name: texts.ui.confirm, exact: true }).click()
  await expect(page.getByRole('dialog', { name: texts.finale.completion, exact: true })).toBeVisible()
  expect(requests).toBe(0)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('room27:notify-events:v1')!).at(-1)))
    .toMatchObject({ state: 'no_auth', attempts: 0, code: 'missing_authorization' })
  expect(await page.locator('[data-notify]').count()).toBe(0)
})

test('QA проверяет токен в Worker и вручную повторяет прерванный запрос с тем же ID', async ({ page }) => {
  const token = randomBytes(32).toString('base64url')
  const cors = () => ({ 'access-control-allow-origin': new URL(page.url()).origin })
  const attempts: string[] = []
  await page.route('**/v1/demo/access', async route => {
    const permitted = await route.request().headerValue('authorization') === `Bearer ${token}`
    return route.fulfill({ status: permitted ? 204 : 401, headers: cors() })
  })
  await page.route(notifyRoute, async route => {
    const request = route.request()
    expect(await request.headerValue('authorization') === `Bearer ${token}`).toBe(true)
    attempts.push(request.postDataJSON().playthroughId)
    if (attempts.length === 1) return route.abort('failed')
    return route.fulfill({ status: 200, json: { status: 'duplicate', delivery: 'uncertain' }, headers: cors() })
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(key => {
    localStorage.setItem('room27:audio-muted:v1', '1')
    navigator.canShare = ({ files } = {}) => files?.[0]?.type === 'application/pdf'
    navigator.share = () => Promise.reject(new DOMException('Canceled', 'AbortError'))
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 4, step: 'corridor' }))
  }, progressKey)
  await page.goto('./?qa=1')
  const roof = page.getByRole('button', { name: texts.finale.openGiftLabel })
  const input = page.getByLabel('Вставь защищённую тестовую ссылку')
  const unlock = page.getByRole('button', { name: 'Открыть QA' })
  await expect(roof).toHaveCount(0)
  await input.fill(randomBytes(32).toString('base64url'))
  await unlock.click()
  await expect(page.getByRole('status')).toHaveText(/Тестовый доступ не подтверждён/)
  await expect(roof).toHaveCount(0)
  // Telegram may deliver the QA URL without its fragment. Pasting restores access.
  const privateLink = new URL(page.url())
  privateLink.hash = `room27-test=${token}`
  await input.fill(privateLink.href)
  await unlock.click()
  await roof.click()
  await page.getByRole('button', { name: texts.finale.openCertificate }).click()
  await demoAttachment(page).click()
  expect(attempts).toEqual([])
  await page.getByRole('button', { name: texts.ui.confirm, exact: true }).click()
  const finalCard = page.getByRole('dialog', { name: texts.finale.completion, exact: true })
  await expect(finalCard).toBeVisible()
  await expect.poll(() => attempts.length).toBe(1)
  const id = attempts[0]
  await page.reload()
  await expect(finalCard).toBeVisible()
  expect(attempts).toEqual([id])
  await page.getByRole('button', { name: texts.ui.close }).click()
  await page.getByRole('button', { name: texts.ui.settings }).click()
  await expect(page.locator('[data-notify=authorization]')).toHaveText('да')
  await expect(page.locator('[data-notify=build]')).not.toBeEmpty()
  await expect(page.locator('[data-notify=confirmed]')).toHaveText('да')
  await expect(page.locator('[data-notify=attempts]')).toHaveText('1')
  await expect(page.locator('[data-notify=state]')).toHaveText('retry')
  await expect(page.locator('[data-notify=error]')).toHaveText(/network_error|interrupted/)
  await expect(page.locator('[data-notify=id]')).toHaveText(id)
  await page.getByRole('button', { name: `Повторить запрос ${id}` }).click()
  await expect(page.locator('[data-notify=state]')).toHaveText('duplicate')
  await expect(page.locator('[data-notify=delivery]')).toHaveText('uncertain')
  await expect(page.locator('[data-notify=attempts]')).toHaveText('2')
  await expect(page.locator('[data-notify=http]')).toHaveText('200')
  await expect(page.getByRole('button', { name: texts.ui.resetActivation })).toHaveCount(0)
  await expect(page.getByRole('button', { name: `Повторить запрос ${id}` })).toHaveCount(0)
  expect(attempts).toEqual([id, id])
  expect(await page.evaluate(token => document.body.textContent?.includes(token), token)).toBe(false)
  await page.getByRole('button', { name: 'Начать новый QA-тест' }).click()
  await expect(roof).toBeEnabled()
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('room27:qa-progress:v1')!).playthroughId)).not.toBe(id)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).step, progressKey)).toBe('corridor')
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()
})

import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { texts } from '../app/data/texts'
import { demoAttachment } from './demo-attachment'
import { mockPersonalGift } from './personal-gift'

test('персональная выдача переживает сбои и перезагрузки, новый проход получает свой подарок', async ({ page }) => {
  const gift = await mockPersonalGift(page)
  let demoRequests = 0
  await page.route('**/v1/demo/**', route => {
    demoRequests++
    return route.abort()
  })
  await page.route('**/demo-certificate*.pdf', route => {
    if (route.request().resourceType() !== 'fetch') return route.continue()
    demoRequests++
    return route.abort()
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await page.addInitScript(() => {
    localStorage.setItem('room27:audio-muted:v1', '1')
    navigator.canShare = ({ files } = {}) => !sessionStorage.getItem('fallback') && files?.[0]?.type === 'application/pdf'
    navigator.share = async ({ files } = {}) => {
      sessionStorage.setItem('shared-filename', files?.[0]?.name ?? '')
      throw new DOMException('Canceled', 'AbortError')
    }
  })
  await page.goto(`./?dev=1${gift.fragment}`)
  await expect(page.getByRole('button', { name: texts.intro.start, exact: true })).toBeVisible()
  expect(new URL(page.url()).hash).toBe('')
  expect(gift.exchanges()).toBe(1)
  const roof = () => page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key)!)
    const playthroughId = saved.playthroughId
    Object.assign(saved, { step: 'reveal', giftOpened: true, certificateOpen: true })
    localStorage.setItem(key, JSON.stringify(saved))
    return playthroughId as string
  }, gift.progressKey)
  const firstRun = await roof()
  gift.setUnavailable(true)
  await page.reload()
  const grab = demoAttachment(page)
  await expect(page.getByText(texts.ui.downloadRetry, { exact: true })).toBeVisible()
  await expect(page.locator('.certificate-viewport img')).toHaveCount(0)
  expect(gift.issues.size).toBe(0)

  gift.setUnavailable(false)
  gift.expireSession()
  await expect(grab).toHaveCount(0)
  await page.getByRole('button', { name: texts.finale.replay, exact: true }).click()
  await expect(page.locator('.gift-search')).toBeVisible()
  // Allow the 401 exchange to finish before advancing past its 12-second timeout.
  await expect.poll(() => gift.issues.size).toBe(1)
  await page.clock.fastForward(20000)
  const livePreview = page.getByRole('img', { name: 'Подарочный сертификат на урок игры на барабанах' })
  await expect(livePreview).toHaveAttribute('src', /^blob:/)
  await expect.poll(() => livePreview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await expect(grab).toBeEnabled()
  expect(gift.exchanges()).toBe(2)
  expect(gift.issues.size).toBe(1)
  const issued = gift.issues.get(firstRun)
  await grab.click()
  const confirm = page.getByRole('button', { name: texts.ui.confirm, exact: true })
  await expect(confirm).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('shared-filename'))).toBe('ROOM27-CERTIFICATE.pdf')
  expect(gift.confirmations).toEqual([])

  await expect(grab).toBeEnabled()
  await page.evaluate(() => sessionStorage.removeItem('shared-filename'))
  await grab.click()
  expect(await page.evaluate(() => sessionStorage.getItem('shared-filename'))).toBe('ROOM27-CERTIFICATE.pdf')
  await expect(page.locator('.gift-search')).toHaveCount(0)
  await page.evaluate(() => sessionStorage.setItem('fallback', '1'))
  await page.reload()
  await expect(grab).toBeEnabled()
  const file = page.waitForEvent('download')
  await grab.click()
  expect((await readFile(await (await file).path())).equals(gift.pdf)).toBe(true)
  expect(gift.issues.size).toBe(1)
  gift.failNextConfirmation()
  await confirm.click()
  const acknowledgement = page.getByRole('dialog', { name: texts.finale.confirmed })
  await expect(page.getByText(texts.ui.confirmRetry, { exact: true })).toBeVisible()
  await expect(acknowledgement).toHaveCount(0)
  await expect.poll(() => gift.confirmations).toEqual([issued])
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  await confirm.click()
  await expect(acknowledgement).toBeVisible()
  await page.clock.fastForward(1199)
  await expect(acknowledgement).toBeVisible()
  await page.clock.fastForward(1)
  const finalCard = page.getByRole('dialog', { name: texts.finale.completion })
  await expect(finalCard).toBeVisible()
  await page.clock.resume()
  await page.reload()
  await expect(finalCard).toBeVisible()
  await expect(finalCard.getByRole('button')).toHaveCount(1)
  await expect(finalCard.getByRole('button', { name: texts.ui.close })).toBeVisible()
  await expect(finalCard.getByRole('link')).toHaveCount(0)
  expect(gift.confirmations).toEqual([issued, issued])
  expect(gift.issues.size).toBe(1)

  await finalCard.getByRole('button', { name: texts.ui.close }).click()
  await expect(finalCard).toHaveCount(0)
  await page.getByRole('button', { name: texts.finale.openGiftLabel }).click()
  await page.getByRole('button', { name: texts.finale.replay }).click()
  await expect(page.getByRole('button', { name: texts.intro.start, exact: true })).toBeVisible()
  const secondRun = await roof()
  expect(secondRun).not.toBe(firstRun)
  await page.reload()
  await expect(page.locator('.gift-search')).toBeVisible()
  await page.clock.fastForward(20000)
  await expect(grab).toBeEnabled()
  await expect.poll(() => gift.issues.size).toBe(2)
  expect(gift.issues.get(secondRun)).not.toBe(issued)
  expect(demoRequests).toBe(0)
  expect(await page.locator('[data-notify]').count()).toBe(0)
})

test('полученный финальный подарок закрыт после очистки локального прогресса', async ({ page }) => {
  const gift = await mockPersonalGift(page, { final: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`./?gift=1${gift.fragment}`)
  let files = 0
  page.on('request', request => {
    if (request.method() === 'GET' && request.url().includes('/v1/gift/')) files++
  })
  const start = page.getByRole('button', { name: texts.intro.start, exact: true })
  const openRoof = async (afterDownload = false) => {
    await expect(start).toBeVisible()
    await page.evaluate(({ key, afterDownload }) => {
      const current = JSON.parse(localStorage.getItem(key)!)
      Object.assign(current, { step: 'reveal', giftOpened: true, certificateOpen: true, downloadStarted: afterDownload })
      localStorage.setItem(key, JSON.stringify(current))
    }, { key: gift.progressKey, afterDownload })
    await page.reload()
  }
  await openRoof(true)
  await page.getByRole('button', { name: texts.ui.confirm, exact: true }).click()
  const completion = page.getByRole('dialog', { name: texts.finale.completion })
  await expect(completion).toBeVisible()
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await page.goto(`./?gift=1${gift.fragment}`)
  await page.reload()
  await openRoof()
  await expect(completion).toBeVisible()
  await expect(demoAttachment(page)).toHaveCount(0)
  expect(gift.issues.size).toBe(1)
  expect(gift.confirmations).toHaveLength(1)
  expect(files).toBe(2)
})

test('персональное приглашение восстанавливается после потери фрагмента', async ({ page }) => {
  const gift = await mockPersonalGift(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./?gift=1')
  const start = page.getByRole('button', { name: texts.intro.start, exact: true })
  await expect(start).toHaveCount(0)
  const input = page.getByLabel('Можно вставить ссылку-приглашение')
  await input.fill(`${page.url()}${gift.fragment}`)
  await input.press('Enter')
  await expect(start).toBeVisible()
  expect(new URL(page.url()).hash).toBe('')
  expect(gift.exchanges()).toBe(1)
  expect(gift.issues.size).toBe(0)
  await page.goto('./')
  await expect(start).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('room27:progress:v1')!).step)).toBe('intro')
  expect(gift.exchanges()).toBe(1)
})

test('чтение поздравления во время загрузки сохраняет выдачу и первый тап открывает PDF', async ({ page }) => {
  const gift = await mockPersonalGift(page)
  await page.clock.install()
  const accessKey = 'room27:personal-access:v1'
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    navigator.canShare = () => true
    navigator.share = async ({ files } = {}) => {
      sessionStorage.setItem('share', JSON.stringify([files?.[0]?.name, navigator.userActivation.isActive]))
      throw new DOMException('Canceled', 'AbortError')
    }
  })
  await page.goto('./')
  await page.evaluate(key => {
    localStorage.setItem('room27:demo-claimed:v1', '1')
    sessionStorage.setItem(key, 'stale')
  }, accessKey)
  await page.goto(`./?gift=1${gift.fragment}`)
  await expect(page.getByRole('button', { name: texts.intro.start, exact: true })).toBeVisible()
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...saved, step: 'reveal' }))
  }, gift.progressKey)
  await page.reload()
  const box = page.getByRole('button', { name: texts.finale.openGiftLabel })
  await expect(box).toBeVisible()
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/v1/gift/*/certificate', async route => {
    await pending
    await route.fallback()
  })
  await page.clock.fastForward(31 * 60_000)
  await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('pageshow'))
  })
  await box.click()
  await page.getByRole('button', { name: texts.finale.openCertificate }).click()
  const grab = demoAttachment(page)
  await expect(grab).toHaveCount(0)
  await expect(page.locator('.gift-search')).toBeVisible()
  await expect.poll(() => gift.issues.size).toBe(1)
  expect(gift.exchanges()).toBe(2)
  await page.clock.fastForward(13000)
  await expect(page.locator('.gift-search')).toContainText(texts.finale.search[3])
  await expect(grab).toHaveCount(0)
  await page.clock.fastForward(10000)
  await expect(grab).toHaveCount(0)
  release()
  await expect(grab).toBeEnabled()
  await expect(page.locator('.certificate-viewport img')).toHaveAttribute('src', /^blob:/)
  await grab.click()
  expect(await page.evaluate(() => sessionStorage.getItem('share'))).toBe(JSON.stringify(['ROOM27-CERTIFICATE.pdf', true]))
  expect(gift.confirmations).toEqual([])
})

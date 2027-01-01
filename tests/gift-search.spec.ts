import { expect, test, type Page } from '@playwright/test'
import { texts } from '../app/data/texts'
import { mockPersonalGift } from './personal-gift'
import { demoAttachment } from './demo-attachment'

async function start(page: Page, reduced = true) {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
  const gift = await mockPersonalGift(page)
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      version: 4, step: 'reveal', giftOpened: true, certificateOpen: true,
    }))
  }, gift.progressKey)
  return gift
}

test('быстрая загрузка, 20 секунд поиска, фон и одновременное появление сертификата', async ({ page, browserName }) => {
  const gift = await start(page, false)
  const assets: string[] = []
  page.on('request', request => {
    if (request.method() === 'GET' && request.url().includes('/v1/gift/')) assets.push(request.url().split('/').pop()!)
  })
  await page.route('**/v1/gift/*/preview', route => route.fulfill({
    path: 'app/assets/demo-certificate.png', contentType: 'image/png',
    headers: { 'access-control-allow-origin': new URL(page.url()).origin },
  }))
  await page.goto(`./?gift=1${gift.fragment}`)
  const scene = page.locator('.gift-search')
  const dialog = page.getByRole('dialog')
  await expect(scene).toBeVisible()
  await expect.poll(() => scene.locator('img').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(362)
  await expect.poll(() => scene.locator('img').evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('reindeer-dance')
  const height = await dialog.evaluate(el => el.offsetHeight)
  const snap = async (name: string) => {
    if (process.env.ROOM27_SCREENSHOTS) await page.screenshot({
      path: `${process.env.ROOM27_SCREENSHOTS}/${browserName}-${name}.png`, scale: 'css',
    })
  }
  await page.waitForTimeout(350)
  await snap('search')
  for (let i = 0; i < 5; i++) {
    if (i) await page.clock.fastForward(4000)
    await expect(scene).toContainText(texts.finale.search[i]!)
    await expect(dialog.locator('h2, .certificate-viewport, .gift-actions, .gift-urgency, progress')).toHaveCount(0)
    expect(await dialog.evaluate(el => el.offsetHeight)).toBe(height)
    if (i === 2) {
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
      await snap('search-long')
      await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    }
  }
  await page.clock.fastForward(4000)
  await expect(demoAttachment(page)).toBeEnabled()
  await expect(scene).toHaveCount(0)
  await expect(dialog.getByRole('heading')).toHaveText(texts.finale.certificateTitle)
  await expect(dialog.locator('.certificate-viewport img')).toBeVisible()
  await expect(dialog.locator('.gift-urgency')).toBeVisible()
  expect(assets.sort()).toEqual(['certificate', 'preview'])
  await page.waitForTimeout(350)
  await snap('ready')
})

for (const asset of ['preview', 'certificate']) {
  test(`повреждённый ${asset} прерывает поиск, повтор восстанавливает выдачу`, async ({ page }) => {
    const gift = await start(page)
    let release!: () => void
    const stalled = new Promise<void>(resolve => { release = resolve })
    const other = asset === 'preview' ? 'certificate' : 'preview'
    await page.route(`**/v1/gift/*/${other}`, async route => {
      await stalled
      await route.abort()
    }, { times: 1 })
    await page.route(`**/v1/gift/*/${asset}`, route => route.fulfill({
      body: 'broken', contentType: asset === 'preview' ? 'image/png' : 'application/pdf',
      headers: { 'access-control-allow-origin': new URL(page.url()).origin },
    }), { times: 1 })
    await page.goto(`./?gift=1${gift.fragment}`)
    await expect(page.getByRole('alert')).toHaveText(texts.ui.downloadRetry)
    release()
    await expect(page.locator('.gift-search, .certificate-viewport')).toHaveCount(0)
    await expect(demoAttachment(page)).toHaveCount(0)
    await page.getByRole('button', { name: texts.finale.replay }).click()
    await expect(page.locator('.gift-search')).toBeVisible()
    await page.clock.fastForward(20000)
    await expect(demoAttachment(page)).toBeEnabled()
    expect(gift.issues.size).toBe(1)
  })
}

test('тайм-аут, поздние реплики и статичный кадр на узком экране', async ({ page }) => {
  const gift = await start(page)
  await page.setViewportSize({ width: 320, height: 568 })
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/v1/gift/*/certificate', async route => {
    await blocked
    await route.abort()
  }, { times: 1 })
  await page.goto(`./?gift=1${gift.fragment}`)
  const scene = page.locator('.gift-search')
  await expect(scene).toBeVisible()
  await expect.poll(() => scene.locator('img').evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('reindeer-still')
  const dialog = page.getByRole('dialog')
  const initial = await dialog.boundingBox()
  await page.clock.fastForward(20000)
  for (const i of [5, 6, 7, 5, 6, 7]) {
    await expect(scene).toContainText(texts.finale.search[i]!)
    expect(await dialog.boundingBox()).toEqual(initial)
    await expect(scene.locator('img')).toBeInViewport({ ratio: .99 })
    await page.clock.fastForward(5000)
  }
  await page.clock.fastForward(11000)
  await expect(page.getByRole('alert')).toBeVisible()
  release()
  await page.getByRole('button', { name: texts.finale.replay }).click()
  await expect(scene).toBeVisible()
  await page.clock.fastForward(20000)
  await expect(demoAttachment(page)).toBeEnabled()
})

test('закрытие, повторное открытие и смена прохождения не показывают старый ответ', async ({ page }) => {
  const gift = await start(page)
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/v1/gift/*/preview', async route => {
    await blocked
    await route.fallback()
  })
  await page.goto(`./?gift=1${gift.fragment}`)
  const scene = page.locator('.gift-search')
  await expect(scene).toBeVisible()
  const close = page.getByRole('button', { name: texts.ui.close })
  await close.click()
  await page.getByRole('button', { name: texts.finale.openCertificate }).click()
  await expect(scene).toBeVisible()
  await close.click()
  await page.getByRole('button', { name: texts.finale.replay }).click()
  release()
  await page.clock.fastForward(61000)
  await expect(page.getByRole('button', { name: texts.intro.start, exact: true })).toBeVisible()
  await expect(page.locator('.certificate-dialog, .gift-search')).toHaveCount(0)
  expect(gift.confirmations).toHaveLength(0)
})

test('410 сразу закрывает оба оригинала, даже если второй запрос завис', async ({ page }) => {
  const gift = await start(page)
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/v1/gift/*/certificate', async route => {
    await blocked
    await route.abort()
  })
  await page.route('**/v1/gift/*/preview', route => route.fulfill({
    status: 410, headers: { 'access-control-allow-origin': new URL(page.url()).origin },
  }))
  await page.goto(`./?gift=1${gift.fragment}`)
  await expect(page.getByRole('dialog', { name: texts.finale.completion })).toBeVisible()
  release()
  await expect(page.locator('.gift-search, .certificate-viewport')).toHaveCount(0)
  expect(gift.confirmations).toHaveLength(0)
})

test('публичное демо загружает оба файла параллельно и ждёт медленное превью', async ({ page }) => {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({
      version: 4, step: 'reveal', giftOpened: true, certificateOpen: true,
    }))
  })
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/demo-certificate*.png', async route => {
    await blocked
    await route.continue()
  })
  const pdf = page.waitForResponse('**/demo-certificate*.pdf')
  await page.goto('./', { waitUntil: 'domcontentloaded' })
  const scene = page.locator('.gift-search')
  const dialog = page.getByRole('dialog')
  await expect(scene).toBeVisible()
  expect((await pdf).ok()).toBe(true)
  await expect.poll(() => scene.locator('img').evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('reindeer-dance')
  for (const [index, line] of texts.finale.search.entries()) {
    if (index) await page.clock.fastForward(index <= 5 ? 4000 : 5000)
    await expect(scene).toContainText(line)
    await expect(dialog.locator('h2, .certificate-viewport, .gift-urgency, .gift-actions')).toHaveCount(0)
  }
  release()
  await expect(demoAttachment(page)).toBeEnabled()
  await expect(scene).toHaveCount(0)
  await expect(dialog.getByRole('heading')).toHaveText(texts.finale.certificateTitle)
  await expect(dialog.getByRole('img', { name: texts.ui.demoPreview })).toBeVisible()
  await expect(dialog.getByText(texts.finale.urgency)).toBeVisible()
})

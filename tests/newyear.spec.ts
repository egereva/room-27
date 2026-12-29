import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { texts } from '../app/data/texts'
import { demoAttachment, serveDemoAttachment } from './demo-attachment'

test.beforeEach(({ page }) => serveDemoAttachment(page))

test('выдаёт один PDF, показывает реплику на 1200 мс и затем отдельную карточку', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 540 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal' })))
  await page.reload()
  const box = page.getByRole('button', { name: texts.finale.openGiftLabel })
  const card = page.getByRole('dialog')
  const certificate = page.getByRole('button', { name: texts.finale.openCertificate })
  const download = demoAttachment(page)
  const confirm = page.getByRole('button', { name: texts.ui.confirm, exact: true })
  const close = page.getByRole('button', { name: texts.ui.close, exact: true })
  const preview = card.getByRole('img', { name: texts.ui.demoPreview })
  const completion = card.getByText(texts.finale.completion, { exact: true })
  const acknowledgement = card.getByText(texts.finale.confirmed, { exact: true })
  const finalCard = page.getByRole('dialog', { name: texts.finale.completion, exact: true })
  await expect(box).toBeEnabled()
  await expect(card).toHaveCount(0)
  await expect(box).not.toHaveClass(/roof-box-open/)
  await expect(page.locator('.roof-snow i').first()).toHaveCSS('animation-name', 'none')
  expect(await box.evaluate(node => getComputedStyle(node, '::after').animationName)).toBe('none')
  await expect(box.locator('.roof-box-art')).toBeVisible()
  expect(await box.locator('.roof-box-art').evaluate(node => getComputedStyle(node, '::after').animationName)).toBe('none')
  await page.reload()
  await box.press('Enter')
  await expect(card.getByRole('heading', { name: texts.finale.title })).toBeVisible()
  await expect(card.locator('.gift-letter p')).toHaveText(texts.finale.congratulation.slice())
  await expect(card.getByText(texts.finale.certificateTitle)).toHaveCount(0)
  await expect(card.getByText(texts.finale.urgency)).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await expect(download).toHaveCount(0)
  await expect(card.getByRole('button', { name: texts.finale.replay })).toBeVisible()

  await page.reload()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await certificate.scrollIntoViewIfNeeded()
  if (isMobile) await certificate.tap()
  else await certificate.click()
  await expect(card.getByRole('heading', { name: texts.finale.certificateTitle })).toBeVisible()
  await expect(card.getByText(texts.finale.urgency)).toBeVisible()
  await expect(completion).toHaveCount(0)
  await expect(acknowledgement).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
  await expect(preview).toBeVisible()
  await page.reload()
  await expect(preview).toBeVisible()
  await expect(confirm).toHaveCount(0)
  await expect.poll(() => preview.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1800)
  const previewSize = (await preview.boundingBox())!
  expect(previewSize.width / previewSize.height).toBeCloseTo(1.5)
  expect(previewSize.width).toBeGreaterThan(240)
  await card.getByRole('button', { name: texts.finale.zoomIn }).click()
  expect((await preview.boundingBox())!.width).toBeGreaterThan(previewSize.width * 2)
  expect(await card.locator('.certificate-viewport').evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  expect(await card.evaluate(node => node.scrollWidth)).toBe(await card.evaluate(node => node.clientWidth))
  await card.getByRole('button', { name: texts.finale.zoomOut }).click()
  await close.click()
  await expect(certificate).toBeFocused()
  await close.click()
  await expect(box).toBeFocused()
  await box.click()
  await certificate.click()
  await expect(download).toBeEnabled()

  const gameUrl = page.url()
  const navigations: string[] = []
  const popups: string[] = []
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations.push(frame.url()) })
  page.context().on('page', popup => popups.push(popup.url()))
  const link = await download.getAttribute('href')
  expect(new URL(link!, gameUrl).pathname).toBe('/v1/demo/certificate')
  await expect(download).toHaveAttribute('target', 'room27-certificate-download')
  await expect(page.locator('iframe[name=room27-certificate-download]')).toHaveAttribute('sandbox', 'allow-downloads')
  const original = await readFile('app/assets/demo-certificate.pdf')
  const downloadPdf = async () => {
    await download.scrollIntoViewIfNeeded()
    const received = page.waitForEvent('download')
    if (isMobile) await download.tap()
    else await download.click()
    const file = await received
    expect(file.suggestedFilename()).toBe('ROOM27-DEMO.pdf')
    expect((await readFile(await file.path())).equals(original)).toBe(true)
    await expect(page).toHaveURL(gameUrl)
    expect(popups).toEqual([])
    expect(navigations).toEqual([])
  }
  await downloadPdf()
  await expect(acknowledgement).toHaveCount(0)
  await expect(completion).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await expect(download).toBeEnabled()
  await expect(card.getByText(texts.finale.urgency)).toHaveCount(0)
  await expect(card.getByText('2027', { exact: true })).toHaveCount(0)
  await expect(confirm).toBeEnabled()
  await expect(confirm).toHaveAccessibleName('Я скачала')
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pagehide'))
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    window.dispatchEvent(new Event('pageshow'))
    window.dispatchEvent(new Event('focus'))
  })
  await expect(confirm).toBeEnabled()
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()

  await page.reload()
  navigations.length = 0
  await expect(completion).toHaveCount(0)
  await expect(acknowledgement).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await expect(download).toBeEnabled()
  await expect(confirm).toBeEnabled()
  await downloadPdf()
  const epoch = Date.UTC(2027, 0, 1)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  await confirm.click()
  const acknowledgementCard = page.getByRole('dialog', { name: texts.finale.confirmed, exact: true })
  await expect(acknowledgementCard).toBeVisible()
  await expect(acknowledgementCard.locator('p')).toHaveText([texts.finale.confirmed])
  await expect(completion).toHaveCount(0)
  await page.reload()
  await expect(acknowledgementCard).toBeVisible()
  await page.clock.runFor(1199)
  await expect(acknowledgementCard).toBeVisible()
  await expect(finalCard).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(finalCard).toBeVisible()
  await page.clock.resume()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await expect(finalCard.locator('p')).toHaveText([texts.finale.completion])
  await expect(finalCard.locator('p')).toBeFocused()
  await expect(finalCard.locator('p')).toHaveCSS('font-family', /PT Mono/)
  await expect(finalCard.getByRole('button')).toHaveCount(1)
  await expect(finalCard.getByRole('status')).toHaveCount(0)
  await expect(finalCard).not.toContainText(/2027|Славно\.|Первый удар/)
  await expect(page.locator('[data-scene=reveal] .scene-art')).toBeVisible()
  await expect(page.locator('[data-scene=reveal] .scene-cat')).toBeVisible()
  await expect(page.locator('.roof-fireworks')).toHaveCount(1)
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 640 })
    const bounds = (await finalCard.boundingBox())!
    expect(bounds.x + bounds.width / 2).toBeCloseTo(width / 2, 0)
    expect(bounds.y + bounds.height / 2).toBeCloseTo(320, 0)
    expect(await finalCard.evaluate(node => node.scrollWidth)).toBe(await finalCard.evaluate(node => node.clientWidth))
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBe('1')
  await page.reload()
  await expect(finalCard).toBeVisible()
  await close.click()
  await expect(finalCard).toHaveCount(0)
  await expect(box).toBeFocused()
  await box.press('Enter')
  await certificate.click()
  await expect(finalCard).toBeVisible()
  await expect(preview).toHaveCount(0)
  await expect(download).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBe('1')
})

test('ошибка подготовки PDF сохраняет право скачать, старый флаг не подтверждает новый файл', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    if (!localStorage.getItem('room27:progress:v1')) {
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal', giftOpened: true }))
      localStorage.setItem('room27:demo-claimed:v1', '1')
    }
  })
  let requests = 0
  await page.route('**/demo-certificate*.pdf', route => {
    if (route.request().resourceType() === 'fetch' && ++requests === 1) return route.fulfill({ status: 503 })
    return route.continue()
  })
  await page.goto('./')
  await page.getByRole('button', { name: texts.finale.openCertificate }).click()
  const dialog = page.getByRole('dialog')
  const download = demoAttachment(dialog)
  const confirm = dialog.getByRole('button', { name: texts.ui.confirm, exact: true })
  await expect(dialog.getByText(texts.ui.downloadRetry)).toBeVisible()
  await expect(confirm).toHaveCount(0)
  await expect(download).toBeEnabled()
  await download.click()
  await expect(download).toBeEnabled()
  await expect(dialog.getByText(texts.ui.downloadRetry)).toHaveCount(0)
  const issued = page.waitForEvent('download')
  await download.click()
  expect((await issued).suggestedFilename()).toBe('ROOM27-DEMO.pdf')
  await expect(confirm).toBeEnabled()
  await expect(dialog.getByText(texts.finale.confirmed)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()
})

test('системное меню получает подготовленный PDF и позволяет повторить попытку после отмены', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal', giftOpened: true, certificateOpen: true }))
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Telegram' })
    let attempts = 0
    navigator.canShare = ({ files } = {}) => files?.[0]?.type === 'application/pdf'
    navigator.share = async ({ files } = {}) => {
      const file = files?.[0]
      document.documentElement.dataset.sharedFile = `${file?.name}:${file?.size}`
      document.documentElement.dataset.shareGesture = String(navigator.userActivation.isActive)
      if (++attempts === 1) throw new DOMException('Canceled', 'AbortError')
    }
  })
  await page.goto('./')
  const gameUrl = page.url()
  const save = page.getByRole('button', { name: texts.finale.download, exact: true })
  const confirm = page.getByRole('button', { name: texts.ui.confirm })
  await save.click()
  const original = await readFile('app/assets/demo-certificate.pdf')
  await expect(page.locator('html')).toHaveAttribute('data-shared-file', `ROOM27-DEMO.pdf:${original.length}`)
  await expect(page.locator('html')).toHaveAttribute('data-share-gesture', 'true')
  await expect(confirm).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Скачать PDF' })).toBeVisible()
  await save.click()
  await expect(confirm).toBeEnabled()
  await expect(save).toBeEnabled()
  await expect(page).toHaveURL(gameUrl)
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()
})

test('запасной способ оставляет адрес для ручного сохранения при отказе буфера обмена', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal', giftOpened: true, certificateOpen: true }))
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Telegram' })
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => Promise.reject(new DOMException('Unavailable', 'NotAllowedError')),
    } })
  })
  await page.goto('./')
  const gameUrl = page.url()
  await page.getByRole('button', { name: 'Скопировать адрес PDF' }).click()
  await expect(page.getByLabel('Открой этот адрес вручную в Safari и сохрани PDF в «Файлы».')).toHaveValue(/\/v1\/demo\/certificate$/)
  await expect(page.getByRole('button', { name: texts.ui.confirm })).toBeEnabled()
  expect(page.context().pages()).toHaveLength(1)
  await expect(page).toHaveURL(gameUrl)
})

test('при появлении коробки ореол усиливается, блик проходит один раз и коробка остаётся доступной', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal', readCopy: ['gift'] }))
  })
  await page.goto('./')
  const box = page.getByRole('button', { name: texts.finale.openGiftLabel })
  await expect(box.locator('.roof-box-art')).toBeVisible()
  const effect = await box.evaluate(node => {
    const sprite = node.querySelector('.roof-box-art')!
    const find = (name: string) => node.getAnimations({ subtree: true })
      .find((animation): animation is CSSAnimation => animation instanceof CSSAnimation && animation.animationName === name)!
    const halo = find('box-arrival')
    const sheen = find('box-sheen')
    for (const animation of [halo, sheen]) animation.pause()
    const sample = (time: number) => {
      halo.currentTime = time
      sheen.currentTime = time
      const glow = getComputedStyle(node, '::after')
      const highlight = getComputedStyle(sprite, '::after')
      return {
        opacity: Number(glow.opacity), shine: Number(highlight.opacity), position: highlight.backgroundPosition,
        haloPointer: glow.pointerEvents, sheenPointer: highlight.pointerEvents, mask: highlight.maskImage,
      }
    }
    const result = {
      start: sample(0), peak: sample(470), later: sample(780), settled: sample(1700),
      iterations: [halo, sheen].map(animation => animation.effect!.getTiming().iterations),
    }
    sample(470)
    return result
  })
  expect(effect.peak.opacity).toBeGreaterThan(effect.start.opacity + .4)
  expect(effect.settled.opacity).toBeLessThan(effect.peak.opacity)
  expect(effect.peak.shine).toBeGreaterThan(.5)
  expect(effect.peak.position).not.toEqual(effect.later.position)
  expect(effect.peak.mask).toContain('gift-box-states')
  expect(effect.settled.shine).toBe(0)
  expect(effect.iterations).toEqual([1, 1])
  expect([effect.peak.haloPointer, effect.peak.sheenPointer]).toEqual(['none', 'none'])
  await box.click()
  await expect(page.getByRole('heading', { name: texts.finale.title })).toBeVisible()
})

test('тестовый сброс позволяет снова подтвердить получение в том же проходе', async ({ page }) => {
  const activationKey = 'room27:demo-claimed:v1'
  const progressKey = 'room27:progress:v1'
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./?dev=1')
  await page.evaluate(({ activationKey, progressKey }) => {
    localStorage.setItem(activationKey, '1')
    localStorage.setItem(progressKey, JSON.stringify({
      version: 4, step: 'reveal', giftOpened: true, downloadStarted: true, readCopy: ['intro', 'note', 'gift'],
    }))
    localStorage.setItem('room27:test-other-data', 'keep')
  }, { activationKey, progressKey })
  await page.reload()

  const dialog = page.getByRole('dialog')
  const certificate = page.getByRole('button', { name: texts.finale.openCertificate })
  const close = page.getByRole('button', { name: texts.ui.close })
  await certificate.click()
  await expect(page.getByRole('dialog', { name: texts.finale.completion, exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: texts.ui.confirm })).toHaveCount(0)
  await close.click()
  const savedProgress = await page.evaluate(key => localStorage.getItem(key), progressKey)
  await page.getByRole('button', { name: texts.ui.settings }).click()
  const reset = dialog.getByRole('button', { name: texts.ui.resetActivation })
  await reset.click()
  await expect(reset).toBeDisabled()
  const storage = await page.evaluate(({ activationKey, progressKey }) => ({
    activation: localStorage.getItem(activationKey),
    progress: localStorage.getItem(progressKey),
    other: localStorage.getItem('room27:test-other-data'),
  }), { activationKey, progressKey })
  expect(storage).toEqual({ activation: null, progress: savedProgress, other: 'keep' })

  await page.reload()
  await certificate.click()
  await expect(dialog.getByText(texts.finale.completion)).toHaveCount(0)
  await expect(demoAttachment(dialog)).toBeEnabled()
  await dialog.getByRole('button', { name: texts.ui.confirm }).click()
  await expect(page.getByRole('dialog', { name: texts.finale.completion, exact: true })).toBeVisible()
  expect(await page.evaluate(key => localStorage.getItem(key), activationKey)).toBe('1')
})

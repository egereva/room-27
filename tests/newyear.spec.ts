import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { texts } from '../app/data/texts'

test('выдаёт один PDF, показывает «Славно.» на 1200 мс и затем отдельную карточку', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 540 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal' })))
  await page.reload()
  const box = page.getByRole('button', { name: texts.finale.openGiftLabel })
  const card = page.getByRole('dialog')
  const certificate = page.getByRole('button', { name: texts.finale.openCertificate })
  const download = page.getByRole('link', { name: texts.finale.download, exact: true })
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
  expect(await box.locator('span').evaluate(node => getComputedStyle(node, '::after').animationName)).toBe('none')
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
  if (isMobile) await certificate.tap()
  else await certificate.click()
  await expect(card.getByRole('heading', { name: texts.finale.certificateTitle })).toBeVisible()
  await expect(card.getByText(texts.finale.urgency)).toBeVisible()
  await expect(completion).toHaveCount(0)
  await expect(acknowledgement).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
  await expect(preview).toBeVisible()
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

  const files: string[] = []
  page.on('download', file => files.push(file.suggestedFilename()))
  const received = page.waitForEvent('download')
  await download.evaluate(element => {
    const link = element as HTMLAnchorElement
    link.addEventListener('click', () => queueMicrotask(() => link.click()), { once: true })
  })
  await download.click()
  const pdf = await readFile(await (await received).path())
  expect(pdf.equals(await readFile('app/assets/demo-certificate.pdf'))).toBe(true)
  await expect(acknowledgement).toHaveCount(0)
  await expect(completion).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await expect(download).toHaveCount(0)
  await expect(card.getByText(texts.finale.urgency)).toHaveCount(0)
  await expect(card.getByText('2027', { exact: true })).toHaveCount(0)
  await expect(confirm).toBeEnabled()
  await expect(confirm).toHaveAccessibleName('Я скачала')
  expect(files).toEqual(['ROOM27-DEMO.pdf'])
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()

  await page.reload()
  await certificate.click()
  await expect(completion).toHaveCount(0)
  await expect(acknowledgement).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await expect(download).toHaveCount(0)
  await expect(confirm).toBeEnabled()
  const epoch = Date.UTC(2027, 0, 1)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  await confirm.click()
  const acknowledgementCard = page.getByRole('dialog', { name: texts.finale.confirmed, exact: true })
  await expect(acknowledgementCard).toBeVisible()
  await expect(acknowledgementCard.locator('p')).toHaveText([texts.finale.confirmed])
  await expect(completion).toHaveCount(0)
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
  await close.click()
  await expect(finalCard).toHaveCount(0)
  await expect(box).toBeFocused()
  await box.press('Enter')
  await certificate.click()
  await expect(finalCard).toBeVisible()
  await expect(preview).toHaveCount(0)
  await expect(download).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
  expect(files).toEqual(['ROOM27-DEMO.pdf'])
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
  const download = dialog.getByRole('link', { name: texts.finale.download, exact: true })
  const confirm = dialog.getByRole('button', { name: texts.ui.confirm, exact: true })
  await expect(dialog.getByText(texts.ui.downloadRetry)).toBeVisible()
  await expect(confirm).toHaveCount(0)
  await expect(download).toBeEnabled()
  await download.click()
  await expect(download).toHaveAttribute('href', /^blob:/)
  const issued = page.waitForEvent('download')
  await download.click()
  expect((await issued).suggestedFilename()).toBe('ROOM27-DEMO.pdf')
  await expect(confirm).toBeEnabled()
  await expect(dialog.getByText(texts.finale.confirmed)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()
})

test('при появлении коробки ореол усиливается, блик проходит один раз и коробка остаётся доступной', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal', readCopy: ['gift'] }))
  })
  await page.goto('./')
  const box = page.getByRole('button', { name: texts.finale.openGiftLabel })
  const effect = await box.evaluate(node => {
    const sprite = node.querySelector('span')!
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
  await expect(dialog.getByRole('link', { name: texts.finale.download })).toHaveCount(0)
  await dialog.getByRole('button', { name: texts.ui.confirm }).click()
  await expect(page.getByRole('dialog', { name: texts.finale.completion, exact: true })).toBeVisible()
  expect(await page.evaluate(key => localStorage.getItem(key), activationKey)).toBe('1')
})

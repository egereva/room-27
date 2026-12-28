import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { texts } from '../app/data/texts'

test('открывает два окна финала, увеличивает сертификат и повторно скачивает PDF', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 640 })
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
  await expect(box).toBeEnabled()
  await expect(card).toHaveCount(0)
  await expect(box).not.toHaveClass(/roof-box-open/)
  await expect(page.locator('.roof-snow i').first()).toHaveCSS('animation-name', 'none')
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

  const files: string[] = []
  page.on('download', file => files.push(file.suggestedFilename()))
  const received = page.waitForEvent('download')
  await download.evaluate(element => {
    const link = element as HTMLAnchorElement
    link.click()
    link.click()
  })
  const pdf = (await readFile(await (await received).path())).toString('latin1')
  expect(pdf).toMatch(/^%PDF-/)
  expect(pdf).toContain('/MediaBox [0 0 900 600]')
  expect(pdf).toMatch(/\/Width 1800\s+\/Height 1200/)
  await expect(confirm).toBeEnabled()
  expect(files).toEqual(['ROOM27-DEMO.pdf'])
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()

  await page.reload()
  await certificate.click()
  await expect(download).toBeEnabled()
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(card.getByText(texts.finale.confirmed)).toBeVisible()
  await page.reload()
  await certificate.click()
  await expect(card.getByText(texts.finale.confirmed)).toBeVisible()
  const repeated = page.waitForEvent('download')
  await download.click()
  expect((await repeated).suggestedFilename()).toBe('ROOM27-DEMO.pdf')
})

test('тестовый сброс удаляет только активацию и позволяет снова подтвердить скачивание', async ({ page }) => {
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
  await expect(dialog.getByRole('status')).toContainText(texts.ui.certificateActive)
  await close.click()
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
  await expect(dialog.getByText(texts.ui.certificateActive)).toHaveCount(0)
  const retry = page.waitForEvent('download')
  await dialog.getByRole('link', { name: texts.finale.download }).click()
  expect((await retry).suggestedFilename()).toBe('ROOM27-DEMO.pdf')
  await dialog.getByRole('button', { name: texts.ui.confirm }).click()
  await expect(dialog.getByRole('status')).toContainText(texts.ui.certificateActive)
})

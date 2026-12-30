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
  await grab.click()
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

  await page.evaluate(() => sessionStorage.setItem('fallback', '1'))
  await page.reload()
  await expect(grab).toBeEnabled()
  const file = page.waitForEvent('download')
  await grab.click()
  expect((await readFile(await (await file).path())).equals(gift.pdf)).toBe(true)
  expect(gift.issues.size).toBe(1)
  gift.failNextConfirmation()
  await confirm.click()
  await expect(page.getByRole('dialog', { name: texts.finale.confirmed })).toBeVisible()
  await expect.poll(() => gift.confirmations).toEqual([issued])
  await page.clock.fastForward(1200)
  const finalCard = page.getByRole('dialog', { name: texts.finale.completion })
  await expect(finalCard).toBeVisible()
  await page.reload()
  await expect(finalCard).toBeVisible()
  const savedAgain = page.waitForEvent('download')
  const redownload = finalCard.getByRole('button', { name: 'Скачать ещё раз' })
  await expect(redownload).toBeEnabled()
  await redownload.click()
  expect((await savedAgain).suggestedFilename()).toBe('ROOM27-CERTIFICATE.pdf')
  await page.clock.fastForward(16000)
  await expect.poll(() => gift.confirmations).toEqual([issued, issued])
  expect(gift.issues.size).toBe(1)

  await finalCard.getByRole('button', { name: texts.ui.close }).click()
  await page.getByRole('button', { name: texts.finale.openGiftLabel }).click()
  await page.getByRole('button', { name: texts.finale.replay }).click()
  await expect(page.getByRole('button', { name: texts.intro.start, exact: true })).toBeVisible()
  const secondRun = await roof()
  expect(secondRun).not.toBe(firstRun)
  await page.reload()
  await expect(grab).toBeEnabled()
  await expect.poll(() => gift.issues.size).toBe(2)
  expect(gift.issues.get(secondRun)).not.toBe(issued)
  expect(demoRequests).toBe(0)
  expect(await page.locator('[data-notify]').count()).toBe(0)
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

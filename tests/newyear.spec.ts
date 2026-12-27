import { expect, test } from '@playwright/test'
import { texts } from '../app/data/texts'

test('восстанавливает коробку и карточку, обрабатывает сбой и двойной тап перед подтверждением', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal' })))
  await page.reload()
  const box = page.getByRole('button', { name: texts.finale.openGiftLabel })
  const card = page.getByRole('dialog')
  const download = page.getByRole('button', { name: texts.finale.download, exact: true })
  const confirm = page.getByRole('button', { name: texts.ui.confirm, exact: true })
  await expect(box).toBeEnabled()
  await expect(card).toHaveCount(0)
  await expect(box).not.toHaveClass(/roof-box-open/)
  await expect(page.locator('.roof-snow i').first()).toHaveCSS('animation-name', 'none')
  await page.reload()
  await box.press('Enter')
  await expect(card.getByRole('heading', { name: texts.finale.title })).toBeVisible()
  await expect(card.locator('.gift-letter p')).toHaveText(texts.finale.congratulation.slice())
  await expect(card.locator('.gift-first-hit')).toHaveText('Первый удар — за тобой! 🥁')
  await expect(card.getByText('Демо-сертификат')).toBeVisible()
  await expect(confirm).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  expect(await card.evaluate(node => node.scrollWidth)).toBe(await card.evaluate(node => node.clientWidth))

  await page.reload()
  await expect(card).toBeVisible()
  await expect(confirm).toHaveCount(0)
  await page.evaluate(() => {
    const original = URL.createObjectURL
    URL.createObjectURL = () => {
      URL.createObjectURL = original
      throw new Error('test download failure')
    }
  })
  await download.click()
  await expect(card.getByText(texts.ui.downloadRetry)).toBeVisible()
  await expect(confirm).toHaveCount(0)
  const files: string[] = []
  page.on('download', file => files.push(file.suggestedFilename()))
  const received = page.waitForEvent('download')
  await download.evaluate(element => {
    const button = element as HTMLButtonElement
    button.click()
    button.click()
  })
  await received
  await expect(confirm).toBeEnabled()
  expect(files).toEqual(['ROOM27-DEMO.html'])
  expect(await page.evaluate(() => localStorage.getItem('room27:demo-claimed:v1'))).toBeNull()

  await page.reload()
  await expect(download).toBeEnabled()
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(card.getByText('Уф. Кажется, спасли.')).toBeVisible()
  await page.reload()
  await expect(card.getByText('Уф. Кажется, спасли.')).toBeVisible()
  await expect(download).toHaveCount(0)
})

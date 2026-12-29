import { expect, test } from '@playwright/test'
import { texts } from '../app/data/texts'

test('десять быстрых тапов вращают кольцо без изменения масштаба страницы', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Requires a touch viewport')
  await page.addInitScript(() => {
    localStorage.setItem('room27:audio-muted:v1', '1')
    if (!localStorage.getItem('room27:progress:v1')) {
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'corridor', rings: [2, 1, 3] }))
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const hotspot = page.getByRole('button', { name: 'Круглый замок', exact: true })
  await expect(hotspot).toHaveCSS('touch-action', 'manipulation')
  await hotspot.tap()
  const scale = () => page.evaluate(() => visualViewport?.scale)
  const initialScale = await scale()
  for (const name of texts.ui.rings) {
    const ring = page.getByRole('button', { name: new RegExp(`^${name}`) })
    await expect(ring).toHaveCSS('touch-action', 'manipulation')
    const target = await ring.boundingBox()
    expect(target).toBeTruthy()
    await ring.evaluate(node => {
      node.dataset.tapCount = '0'
      node.addEventListener('click', () => { node.dataset.tapCount = String(Number(node.dataset.tapCount) + 1) })
    })
    for (let tap = 0; tap < 10; tap++) await page.touchscreen.tap(target!.x + target!.width / 2, target!.y + target!.height / 2)
    await expect(ring).toHaveAttribute('data-tap-count', '10')
    expect(await scale()).toBe(initialScale)
  }
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('room27:progress:v1')!).rings)).toEqual([0, 3, 1])

  const restore = async (step: string) => {
    await page.evaluate(step => localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step })), step)
    await page.reload()
  }
  await restore('personal')
  const wheel = page.getByRole('spinbutton').first()
  await expect(wheel).toHaveCSS('touch-action', /pan-x/)
  const wheelBounds = (await wheel.boundingBox())!
  const digit = Number(await wheel.getAttribute('aria-valuenow'))
  await page.touchscreen.tap(wheelBounds.x + wheelBounds.width / 2, wheelBounds.y + wheelBounds.height / 4)
  await expect(wheel).toHaveAttribute('aria-valuenow', String((digit + 1) % 10))

  await restore('safe')
  await page.locator('.hotspot[data-target=container]').tap()
  await expect(page.locator('.code-form button[type=submit]')).toHaveCSS('touch-action', 'manipulation')
  await restore('bells')
  await expect(page.getByRole('button', { name: /^Колокольчик 1\./ })).toHaveCSS('touch-action', 'manipulation')
})

for (const mode of ['slow', 'failed'] as const) {
  test(`кнопка подарка доступна с холодным кешем при загрузке спрайта: ${mode}`, async ({ page }) => {
    let release!: () => void
    const holdImage = new Promise<void>(resolve => { release = resolve })
    const isGiftSheet = (url: string) => /gift-box-states[^/]*\.png(?:\?.*)?$/.test(url)
    await page.route(url => isGiftSheet(url.href), async route => {
      if (mode === 'failed') return route.abort()
      await holdImage
      return route.continue().catch(() => undefined)
    })
    await page.route(/05-rooftop-clean[^/]*\.png(?:\?.*)?$/, route => route.abort())
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      localStorage.setItem('room27:audio-muted:v1', '1')
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'bells', bellCount: 10, heardPhrase: true }))
    })
    try {
      const prefetch = page.waitForRequest(request => isGiftSheet(request.url()))
      await page.goto('./', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.bell-challenge')).toHaveAttribute('data-phase', 'answer')
      await prefetch
      await page.getByRole('button', { name: /^Колокольчик 3\./ }).click()
      const gift = page.getByRole('button', { name: texts.finale.openGiftLabel })
      await expect(gift).toBeEnabled()
      await expect(gift.getByText('Забирай!')).toBeVisible()
      for (const hidden of [true, false]) {
        await page.evaluate(hidden => {
          Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
          document.dispatchEvent(new Event('visibilitychange'))
        }, hidden)
      }
      await gift.getByText('Забирай!').click()
      await expect(page.getByRole('heading', { name: texts.finale.title })).toBeVisible()
    } finally {
      release()
    }
  })
}

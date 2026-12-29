import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { texts } from '../app/data/texts'
import { sharesForOrder } from '../app/game/plate'
import { arrangePlate } from './plate-fixtures'

const progressKey = 'room27:progress:v1'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const shares = (page: Page) => page.locator('[data-share]').evaluateAll(nodes => nodes.map(node => Number.parseFloat((node.textContent ?? '').replace(',', '.'))))

async function openPlate(page: Page) {
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 4, step: 'street', readCopy: ['intro'] }))
  }, progressKey)
  await page.goto('./?dev=1')
  await button(page, texts.hotspots.panel).waitFor()
  await page.clock.runFor(1)
  await button(page, texts.hotspots.panel).click()
}

test('границы тарелки двигаются мышью и касанием, доли восстанавливаются после перезагрузки', async ({ page, isMobile, browserName }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.clock.install()
  await openPlate(page)
  await expect(page.getByRole('heading', { name: texts.street.puzzle.title, exact: true })).toBeVisible()
  await expect(page.getByText(texts.street.puzzle.instruction, { exact: true })).toBeVisible()
  const plate = page.locator('.macro-plate')
  const sliders = page.getByRole('slider')
  const initial = Object.values(sharesForOrder([]))
  expect(initial).toEqual([1 / 3, 1 / 3, 1 / 3])
  expect(initial.reduce((sum, share) => sum + share, 0)).toBe(1)
  await expect(sliders).toHaveCount(2)
  await expect(sliders.first()).toHaveAttribute('aria-valuenow', '33.33')
  await expect(sliders.last()).toHaveAttribute('aria-valuenow', '66.67')
  await expect(page.locator('[data-share]')).toHaveText(['33,33%', '33,33%', '33,33%'])
  await expect(page.locator('.macro-plate + .macro-instructions')).toHaveText(texts.street.puzzle.drag)
  await expect(page.locator('.macro-instructions')).toHaveCSS('text-align', 'center')
  await expect(plate.locator('path.macro-slice')).toHaveCount(3)
  const files = await plate.locator('image').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')?.split('/').pop()?.split('.')[0]))
  expect(files).toEqual(['plate-base', 'food-protein', 'food-fat', 'food-carbs'])
  const cdp = isMobile && browserName === 'chromium' ? await page.context().newCDPSession(page) : undefined

  async function drag(index: number, target: number) {
    const handle = sliders.nth(index)
    await handle.scrollIntoViewIfNeeded()
    const hit = (await handle.boundingBox())!
    const box = (await plate.boundingBox())!
    const from = { x: hit.x + hit.width / 2, y: hit.y + hit.height / 2 }
    const turn = 2 * Math.PI * target / 100
    const to = { x: box.x + box.width * (.5 + .43 * Math.sin(turn)), y: box.y + box.height * (.5 - .43 * Math.cos(turn)) }
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(to.x, to.y, { steps: 4 })
      await page.mouse.up()
    }
    await expect(handle).toHaveAttribute('aria-valuenow', String(target))
  }

  await drag(0, 42)
  await drag(1, 75)
  expect(await shares(page)).toEqual([42, 33, 25])
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 570 })
    const dialog = page.getByRole('dialog')
    expect(await dialog.evaluate(node => node.scrollWidth)).toBe(await dialog.evaluate(node => node.clientWidth))
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect((await sliders.first().boundingBox())!.width).toBeGreaterThanOrEqual(44)
    expect(await shares(page)).toEqual([42, 33, 25])
  }
  await button(page, texts.ui.check).click()
  await expect(page.getByRole('dialog')).toContainText(texts.feedback.entry)
  await button(page, texts.ui.close).click()
  await button(page, texts.hotspots.panel).click()
  expect(await shares(page)).toEqual([42, 33, 25])
  await page.reload()
  await button(page, texts.hotspots.panel).click()
  expect(await shares(page)).toEqual([42, 33, 25])
  await sliders.first().press('End')
  await sliders.last().press('Home')
  const bounded = await shares(page)
  expect(Math.min(...bounded)).toBe(12)
  expect(bounded.reduce((sum, share) => sum + share, 0)).toBe(100)
  await arrangePlate(page, true)
  await button(page, texts.ui.check).click()
  await expect(page.locator('.reward-digit')).toHaveText('2')
  await page.reload()
  await expect(page.locator('.reward-digit')).toHaveText('2')
  await button(page, texts.street.reward.button).click()
  await button(page, texts.ui.settings).click()
  await button(page, texts.ui.reset).click()
  await button(page, texts.intro.start).click()
  await button(page, texts.hotspots.panel).click()
  await expect(page.locator('[data-share]')).toHaveText(['33,33%', '33,33%', '33,33%'])
})

test('старые попытки восстанавливаются по сохранённому порядку', async ({ page }) => {
  const attempt = { version: 4, step: 'street', order: ['carbs', 'fat', 'protein'] }
  await page.addInitScript(({ key, saved }) => {
    const invalid = new URLSearchParams(location.search).has('invalid-shares')
    const plateShares = invalid ? { protein: .6, fat: .3, carbs: .2 } : undefined
    localStorage.setItem(key, JSON.stringify({ ...saved, plateShares }))
  }, { key: progressKey, saved: attempt })
  for (const path of ['./?dev=1', './?dev=1&invalid-shares=1']) {
    await page.goto(path)
    await button(page, texts.hotspots.panel).click()
    expect(await shares(page)).toEqual([56, 28, 16])
  }
})

test('подсказка работает сразу, автопомощь сначала показывает сектор, затем регулирует долю', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const epoch = Date.UTC(2027, 0, 1)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  await openPlate(page)
  const hint = button(page, texts.ui.hint)
  const assist = button(page, texts.ui.assist)
  await page.clock.runFor(1)
  await hint.click()
  await expect(page.getByRole('dialog')).toContainText(texts.street.puzzle.hint)
  await page.clock.runFor(39_998)
  await expect(assist).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(assist).toBeEnabled()
  await page.clock.runFor(1)
  await assist.click()
  await expect(page.locator('[data-macro=fat]')).toHaveClass(/macro-suggested/)
  expect(await shares(page)).toEqual([33.33, 33.33, 33.33])
  await assist.click()
  expect(await shares(page)).toEqual([42, 16, 42])
  await assist.click()
  await expect(page.locator('[data-macro=protein]')).toHaveClass(/macro-suggested/)
  await assist.click()
  expect(await shares(page)).toEqual([28, 16, 56])
  await button(page, texts.ui.check).click()
  await expect(page.locator('.reward-digit')).toHaveText('2')
})

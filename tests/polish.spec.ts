import { expect, test } from '@playwright/test'
import type { Page, TestInfo } from '@playwright/test'
import { texts } from '../app/data/texts'

const sequence = [3, 3, 3, 3, 3, 3, 3, 4, 1, 2, 3]
const progressKey = 'room27:progress:v1'
const hit = (page: Page, id: number) => page.getByRole('button', { name: new RegExp(`^Колокольчик ${id}\\.`) })
const progress = (page: Page) => page.locator('.bell-progress .done')
const phase = (page: Page) => page.locator('.bell-challenge')
const reveal = (page: Page) => page.locator('[data-scene=reveal]')

test.use({ trace: process.env.ROOM27_POLISH_TRACE ? 'on' : 'retain-on-failure' })

async function restore(page: Page, step: string, version = 4) {
  await page.evaluate(({ step, version, progressKey }) => {
    localStorage.setItem(progressKey, JSON.stringify({ version, step }))
  }, { step, version, progressKey })
  await page.reload()
}

async function screenshot(page: Page, info: TestInfo, name: string) {
  if (!process.env.ROOM27_SCREENSHOTS) return
  await page.screenshot({ animations: 'disabled', path: `${process.env.ROOM27_SCREENSHOTS}/${info.project.name}-${name}.png` })
}

test('сбрасывает неверный ручной повтор, изолирует показы и открывает финал ровно раз', async ({ page }, info) => {
  await page.clock.install()
  await page.goto('./')
  await restore(page, 'bells')
  const show = page.getByRole('button', { name: 'Показать мелодию', exact: true })
  const repeat = page.getByRole('button', { name: 'Показать ещё раз', exact: true })
  const send = async (ids: number[]) => {
    for (const id of ids) await hit(page, id).dispatchEvent('click')
  }
  await expect(phase(page)).toHaveAttribute('data-phase', 'idle')
  await send(sequence)
  await expect(progress(page)).toHaveCount(0)
  await show.click()
  await expect(phase(page)).toHaveAttribute('data-phase', 'showing')
  await send(sequence)
  await expect(progress(page)).toHaveCount(0)
  await page.reload()
  await expect(phase(page)).toHaveAttribute('data-phase', 'idle')

  await show.click()
  await page.clock.runFor(5350)
  await expect(phase(page)).toHaveAttribute('data-phase', 'answer')
  await send(Array<number>(11).fill(4))
  await expect(progress(page)).toHaveCount(0)
  await expect(reveal(page)).toHaveCount(0)
  await send(sequence.slice(0, -1))
  await expect(progress(page)).toHaveCount(10)
  await send([4])
  await expect(progress(page)).toHaveCount(0)
  await expect(page.locator('.bell-status')).toContainText('Не совпало')
  await screenshot(page, info, 'bells-error')
  await send([3, 1, 3, 3, 1])
  await expect(progress(page)).toHaveCount(0)
  await send([3, 3])
  await expect(progress(page)).toHaveCount(2)

  await page.getByRole('button', { name: 'Медленный показ' }).click()
  await repeat.click()
  await expect(progress(page)).toHaveCount(0)
  await send(sequence)
  await expect(progress(page)).toHaveCount(0)
  await page.clock.runFor(5350)
  await expect(phase(page)).toHaveAttribute('data-phase', 'showing')
  await screenshot(page, info, 'bells-repeat')
  await page.clock.runFor(1850)
  await expect(phase(page)).toHaveAttribute('data-phase', 'answer')
  await page.getByRole('button', { name: 'Автопомощь' }).click()
  await expect(page.locator('.bell-hint')).toHaveAttribute('aria-label', /^Колокольчик 3\./)
  await expect(progress(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Автопомощь' }).click()
  await send(sequence.slice(0, 4))
  await page.reload()
  await expect(progress(page)).toHaveCount(4)
  await send(sequence.slice(4))
  await send([4, 1, 2, 3])
  await expect(phase(page)).toHaveAttribute('data-phase', 'winning')
  await page.clock.runFor(2000)
  await expect(reveal(page)).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Хватаю!' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Открыть подарок' })).toBeVisible()
  await expect(page.locator('.bell-challenge')).toHaveCount(0)
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).step, progressKey)).toBe('reveal')
})

test('подвешивает четыре колокольчика разных размеров в один ряд', async ({ page, isMobile }, info) => {
  await page.goto('./')
  await restore(page, 'bells')
  const widths = isMobile ? [320, 375, 390, 430] : [1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: isMobile ? 700 : 900 })
    const rack = page.locator('.bell-rack')
    const boxes = await rack.locator('.bell-button').evaluateAll(buttons => buttons.map(button => {
      const { x, y, width, height, right } = button.getBoundingClientRect()
      const metal = button.querySelector('.bell-metal')!
      const bounds = metal.getBoundingClientRect()
      const support = button.querySelector('.bell-hanging')!.getBoundingClientRect()
      const eye = getComputedStyle(metal).transformOrigin.split(' ').map(value => parseFloat(value))
      return {
        x, y, width, height, right, visibleHeight: bounds.height,
        aspect: bounds.width / bounds.height,
        strung: Math.abs(bounds.x + eye[0] - (support.x + support.width / 2)) < 1
          && Math.abs(bounds.y + eye[1] - support.bottom) < 1
          && support.top < button.parentElement!.getBoundingClientRect().top + 7,
        hittable: document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') === button,
      }
    }))
    expect(boxes).toHaveLength(4)
    expect(new Set(boxes.map(box => box.y)).size).toBe(1)
    for (const [index, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(width)
      expect(box.aspect).toBeCloseTo(1.5)
      expect(box.strung && box.hittable).toBe(true)
      if (index > 0) expect(boxes[index - 1].visibleHeight - box.visibleHeight).toBeGreaterThan(4)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await screenshot(page, info, `bells-${width}`)
  }
})

test('реплика на улице помещается под котом и не закрывает точки', async ({ page, isMobile }, info) => {
  await page.goto('./')
  await restore(page, 'street')
  const widths = isMobile ? [320, 375, 390, 430] : [1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: isMobile ? 700 : 900 })
    await page.getByRole('button', { name: texts.hotspots.cat }).click()
    const bubble = page.locator('.cat-bubble')
    await expect(bubble).toHaveText(texts.street.cat)
    const box = await bubble.evaluate(node => {
      const scene = node.parentElement!
      const frame = scene.getBoundingClientRect()
      const cat = scene.querySelector('.scene-cat')!.getBoundingClientRect()
      const rect = node.getBoundingClientRect()
      const points = [...scene.querySelectorAll('.hotspot')].map(point => point.getBoundingClientRect())
      return {
        belowCat: rect.top >= cat.top,
        fits: rect.left >= frame.left && rect.right <= frame.right && rect.bottom <= frame.bottom,
        wide: rect.width >= frame.width * .6,
        covered: points.some(point => rect.left < point.right && rect.right > point.left && rect.top < point.bottom && rect.bottom > point.top),
      }
    })
    expect(box).toEqual({ belowCat: true, fits: true, wide: true, covered: false })
    await screenshot(page, info, `street-bubble-${width}`)
  }
})

test('восстанавливает старую попытку бёрпи и подсказывает новый кадр', async ({ page, isMobile }, info) => {
  await page.goto('./')
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({
      version: 4, step: 'reception-awake', layout: ['return', 'plank', 'floor', 'jump', 'press'],
      order: ['floor', 'plank', 'press', 'return', 'jump'],
    }))
  }, progressKey)
  await page.reload()
  await page.getByRole('button', { name: texts.hotspots.terminal, exact: true }).click()
  const cards = page.locator('.order-option')
  await expect(cards).toHaveCount(6)
  const widths = isMobile ? [320, 375, 430, 390] : [1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: isMobile ? 700 : 900 })
    const boxes = await cards.evaluateAll(elements => elements.map(element => {
      const { x, y, right } = element.getBoundingClientRect()
      return { x, y, right }
    }))
    expect(new Set(boxes.map(box => box.x)).size).toBe(3)
    expect(new Set(boxes.map(box => box.y)).size).toBe(2)
    expect(boxes.every(box => box.x >= 0 && box.right <= width)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await expect(page.locator('.order-picked li')).toHaveCount(3)
  await expect(page.getByRole('button', { name: texts.ui.check, exact: true })).toBeDisabled()
  await expect(page.locator('[data-item=plank] .order-tile').first()).toHaveAttribute('data-motion', '←')
  const rise = page.locator('.order-option[data-item=rise]')
  await expect(rise.locator('.order-tile')).toHaveCSS('background-image', /santa-burpee-rise/)
  await expect(rise.locator('.order-tile')).toHaveAttribute('data-motion', '↑')
  await page.getByRole('button', { name: texts.ui.hint, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(texts.feedback.terminalMotionHint)
  await page.getByRole('button', { name: texts.ui.assist, exact: true }).click()
  await expect(rise).toHaveClass(/order-suggested/)
  await page.getByRole('button', { name: texts.ui.assist, exact: true }).click()
  await expect(page.locator('.order-picked li').last()).toHaveAttribute('data-item', 'rise')
  await screenshot(page, info, 'burpee-six-frames')
  await page.locator('.order-option[data-item=return]').click()
  await page.locator('.order-option[data-item=jump]').click()
  await page.getByRole('button', { name: texts.ui.check, exact: true }).click()
  await expect(page.locator('.reward-digit')).toHaveText('7')
  await page.reload()
  await expect(page.locator('.reward-digit')).toHaveText('7')
  await restore(page, 'key')
  await page.getByRole('button', { name: texts.ui.fragmentCount(2) }).click()
  await expect(page.locator('.fragment-digit')).toHaveText(['2', '7'])
})

test('выдаёт 2, показывает реакцию кота и сохраняет открытие сейфа', async ({ page }) => {
  await page.goto('./')
  await restore(page, 'street')
  await page.getByRole('button', { name: 'Входная панель' }).click()
  for (const id of ['fat', 'protein', 'carbs']) await page.locator(`.order-option[data-item=${id}]`).click()
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.locator('.reward-card')).toContainText('◇')
  await expect(page.locator('.reward-digit')).toHaveText('2')
  await page.getByRole('button', { name: 'Ладно', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Входная дверь' })).toHaveClass(/hotspot-guide/)

  await restore(page, 'room')
  const fridge = page.getByRole('button', { name: 'Красный холодильник' })
  const cake = page.getByRole('button', { name: 'Сырничек' })
  const offer = async () => {
    await fridge.click()
    await cake.evaluate(element => {
      const option = element as HTMLButtonElement
      option.click()
      option.click()
    })
  }
  await offer()
  await expect(page.locator('.scene-cat')).toHaveAttribute('data-pose', 'pleased')
  await expect(page.locator('.cat-bubble')).toHaveText('Опа, сырничек!')
  await expect(page.getByRole('button', { name: 'Звёздный атлас' })).toHaveCount(0)
  await expect(page.locator('.scene-cat')).toHaveAttribute('data-pose', 'fed')
  await expect(page.getByRole('button', { name: 'Звёздный атлас' })).toHaveClass(/hotspot-guide/)

  await restore(page, 'room')
  await offer()
  await expect(page.locator('.scene-cat')).toHaveAttribute('data-pose', 'pleased')
  await expect(page.getByRole('button', { name: 'Звёздный атлас' })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.scene-cat')).toHaveAttribute('data-pose', 'fed')
  await expect(page.getByRole('button', { name: 'Звёздный атлас' })).toBeVisible()
  await expect(page.locator('.cat-bubble')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  for (const [step, title] of [['safe', 'Невероятно, но факт'], ['safe-open', 'Бдыщ'], ['personal', 'Не было печали']]) {
    await restore(page, step, 3)
    if (step === 'safe') await page.getByRole('button', { name: 'Панель сейфа' }).click()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  }
  await restore(page, 'personal', 2)
  await expect(page.getByRole('button', { name: 'Открыть конверт' })).toBeVisible()
})

test('восемь колёс помещаются на 320 px и реагируют на клавиши, свайп и прокрутку', async ({ page, isMobile }, info) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('./')
  await restore(page, 'personal')
  const wheels = page.getByRole('spinbutton')
  await expect(wheels).toHaveCount(8)
  const boxes = await wheels.evaluateAll(items => items.map(item => {
    const rect = item.getBoundingClientRect()
    return { top: rect.top, width: rect.width, height: rect.height, right: rect.right, left: rect.left }
  }))
  expect(new Set(boxes.map(box => box.top)).size).toBe(1)
  expect(Math.max(...boxes.map(box => box.width)) - Math.min(...boxes.map(box => box.width))).toBeLessThan(1)
  for (const box of boxes) {
    expect(box.left).toBeGreaterThan(0)
    expect(box.right).toBeLessThan(320)
    expect(box.width).toBeGreaterThanOrEqual(24)
    expect(box.height).toBeGreaterThanOrEqual(60)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const first = wheels.first()
  await first.press('ArrowDown')
  await expect(first).toHaveAttribute('aria-valuenow', '9')
  await first.press('0')
  await expect(first).toHaveAttribute('aria-valuenow', '0')

  const box = (await first.boundingBox())!
  const x = box.x + box.width / 2
  const start = box.y + box.height * .74
  const end = box.y + box.height * .23
  if (isMobile) {
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: end }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await expect(first).toHaveAttribute('aria-valuenow', '1')
    await wheels.nth(1).tap({ position: { x: 9, y: 8 } })
    await expect(wheels.nth(1)).toHaveAttribute('aria-valuenow', '1')
  } else {
    await page.mouse.move(x, start)
    await page.mouse.down()
    await page.mouse.move(x, end, { steps: 4 })
    await page.mouse.up()
    await expect(first).toHaveAttribute('aria-valuenow', '1')
    await page.mouse.wheel(0, 64)
    await expect(first).toHaveAttribute('aria-valuenow', '0')
  }
  await screenshot(page, info, 'last-lock-320')
  await expect(page.locator('[data-scene=bells]')).toHaveCount(0)
})

import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { texts } from '../app/data/texts'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const assist = (page: Page) => button(page, texts.ui.assist)
const hint = (page: Page) => button(page, texts.ui.hint)
const progressKey = 'room27:progress:v1'

async function start(page: Page, step: string, heardPhrase = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const epoch = Date.UTC(2027, 0, 1)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  await page.goto('./?dev=1')
  await page.evaluate(({ key, step, heardPhrase }) => {
    localStorage.setItem(key, JSON.stringify({ version: 4, step, heardPhrase, readCopy: ['intro'] }))
  }, { key: progressKey, step, heardPhrase })
  await page.reload()
  await page.locator('.game-shell').waitFor()
}

async function openPuzzle(page: Page, opener: string) {
  // Vue filters clicks stamped at the same instant its handlers were attached.
  await page.clock.runFor(1)
  await button(page, opener).click()
}

const puzzles = [
  { title: 'входная панель', step: 'street', opener: texts.hotspots.panel },
  { title: 'терминал', step: 'reception-awake', opener: texts.hotspots.terminal },
  { title: 'круглый замок', step: 'corridor', opener: texts.hotspots.lock },
  { title: 'атлас', step: 'atlas', opener: texts.hotspots.atlas },
  { title: 'кодовый замок', step: 'personal', opener: null },
  { title: 'колокольчики', step: 'bells', opener: null },
] as const

for (const puzzle of puzzles) {
  test(`${puzzle.title}: автопомощь скрыта на 0 и 39 секундах и доступна на 40-й`, async ({ page }) => {
    const bells = puzzle.step === 'bells'
    await start(page, puzzle.step, bells)
    if (puzzle.opener) await openPuzzle(page, puzzle.opener)
    const ordinaryHint = bells ? button(page, texts.ui.repeat) : hint(page)
    await expect(ordinaryHint).toBeEnabled()
    const bounds = await ordinaryHint.boundingBox()
    await expect(assist(page)).toHaveCount(0)
    await page.clock.runFor(39_000)
    await expect(assist(page)).toHaveCount(0)
    await page.clock.runFor(999)
    await expect(assist(page)).toHaveCount(0)
    await page.clock.runFor(1)
    await expect(assist(page)).toBeEnabled()
    expect(await ordinaryHint.boundingBox()).toEqual(bounds)
  })
}

test('экран колокольчиков ставит таймер на паузу под настройками и сохраняет показ мелодии', async ({ page }) => {
  await start(page, 'bells')
  const show = button(page, texts.ui.show)
  await expect(show).toBeEnabled()
  await page.clock.runFor(20_000)
  await button(page, texts.ui.settings).click()
  await page.clock.runFor(45_000)
  await button(page, texts.ui.close).click()
  await page.clock.runFor(19_000)
  await expect(assist(page)).toHaveCount(0)
  await page.clock.runFor(1000)
  await expect(assist(page)).toBeVisible()
  await expect(assist(page)).toBeDisabled()
  await show.click()
  await page.clock.runFor(6000)
  await expect(assist(page)).toBeEnabled()
})

test('ошибка, закрытие, фон и перезагрузка сохраняют накопленное время', async ({ page }) => {
  await start(page, 'street')
  await openPuzzle(page, texts.hotspots.panel)
  await page.clock.runFor(16_000)
  for (const id of ['carbs', 'protein', 'fat']) await page.locator(`.order-option[data-item=${id}]`).click()
  await button(page, texts.ui.check).click()
  await expect(page.getByRole('dialog')).toContainText(texts.feedback.entry)
  await page.clock.runFor(7000)
  await button(page, texts.ui.close).click()
  await page.clock.runFor(90_000)

  await button(page, texts.hotspots.panel).click()
  await expect(assist(page)).toHaveCount(0)
  await page.clock.runFor(8000)
  const setHidden = (hidden: boolean) => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await setHidden(true)
  await page.clock.runFor(90_000)
  await expect(assist(page)).toHaveCount(0)
  await setHidden(false)
  await page.clock.runFor(4000)
  await button(page, texts.ui.close).click()
  await page.reload()
  await button(page, texts.hotspots.panel).waitFor()
  await openPuzzle(page, texts.hotspots.panel)
  await page.clock.runFor(4000)
  await expect(assist(page)).toHaveCount(0)
  await page.clock.runFor(1000)
  await expect(assist(page)).toBeEnabled()
})

test('решение завершает таймер, следующее задание независимо, новая игра сбрасывает оба', async ({ page }) => {
  await start(page, 'street')
  await openPuzzle(page, texts.hotspots.panel)
  await page.clock.runFor(39_000)
  for (const id of ['fat', 'protein', 'carbs']) await page.locator(`.order-option[data-item=${id}]`).click()
  await button(page, texts.ui.check).click()
  const entryTime = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('room27:assist-time:v1') ?? '{}').entry)
  expect(await entryTime()).toBe(39_000)
  await page.clock.runFor(40_000)
  expect(await entryTime()).toBe(39_000)
  await button(page, texts.street.reward.button).click()
  await button(page, texts.hotspots.entry).click()
  await page.clock.runFor(1)
  await button(page, texts.hotspots.bell).click()
  await button(page, texts.hotspots.terminal).click()
  await expect(assist(page)).toHaveCount(0)
  await page.clock.runFor(39_000)
  await expect(assist(page)).toHaveCount(0)
  await page.clock.runFor(1000)
  await expect(assist(page)).toBeEnabled()
  await button(page, texts.ui.close).click()
  await button(page, texts.ui.settings).click()
  await page.clock.runFor(1)
  await button(page, texts.ui.reset).click()
  await expect(button(page, texts.intro.start)).toBeEnabled()
  expect(await page.evaluate(() => sessionStorage.getItem('room27:assist-time:v1'))).toBeNull()
  await page.clock.runFor(1)
  await button(page, texts.intro.start).click()
  await page.clock.runFor(1)
  await button(page, texts.hotspots.panel).click()
  await page.clock.runFor(39_000)
  await expect(assist(page)).toHaveCount(0)
  await page.clock.runFor(1000)
  await expect(assist(page)).toBeEnabled()
})

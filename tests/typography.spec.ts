import { expect, test } from '@playwright/test'
import type { Page, TestInfo } from '@playwright/test'
import { texts } from '../app/data/texts'

const progressKey = 'room27:progress:v1'

async function restore(page: Page, step: string, giftOpened = false) {
  await page.evaluate(({ progressKey, step, giftOpened }) => {
    localStorage.setItem(progressKey, JSON.stringify({ version: 4, step, giftOpened }))
  }, { progressKey, step, giftOpened })
  await page.reload()
}

async function screenshot(page: Page, info: TestInfo, name: string) {
  if (!process.env.ROOM27_SCREENSHOTS) return
  await page.screenshot({ animations: 'disabled', path: `${process.env.ROOM27_SCREENSHOTS}/${info.project.name}-${name}.png` })
}

test('печатает кириллицу и цельные эмодзи, сохраняет переносы и позволяет пропустить печать', async ({ page }) => {
  const epoch = Date.UTC(2027, 0, 1)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  const copy = 'Привет, Ёж! 👩🏽‍🚀\nВторая строка.\n\nНовый абзац с <b>текстом</b>.'
  await page.route(/\.(?:js|ts)(?:\?.*)?$/, async route => {
    const response = await route.fetch()
    const original = await response.text()
    let body = original
    for (const text of [texts.intro.story, texts.street.cat]) {
      for (const quote of ['"', "'", '`']) {
        for (const encoded of [text, text.replaceAll('\n', '\\n')]) {
          body = body.replaceAll(quote + encoded + quote, JSON.stringify(copy))
        }
      }
    }
    if (original === body) return route.fulfill({ response })
    const headers = response.headers()
    delete headers['content-length']
    delete headers['content-encoding']
    await route.fulfill({ response, headers, body })
  })

  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('./', { waitUntil: 'domcontentloaded' })
  const invite = page.locator('.invitation-text')
  const start = page.locator('.start-button')
  const skip = page.getByRole('button', { name: texts.ui.skipTyping })
  await expect(invite).toHaveAttribute('data-typing', 'active')
  await expect(invite.locator('p')).toHaveText(copy)
  await expect(invite.locator('p b')).toHaveCount(0)
  await expect(invite.locator('p > span > span').filter({ hasText: '👩🏽‍🚀' })).toHaveCount(1)
  await expect(start).toBeDisabled()
  await page.clock.runFor(80)
  await expect.poll(() => invite.locator('.typing-pending').count()).toBeGreaterThan(0)
  const before = await invite.boundingBox()
  const actionBox = () => start.evaluate(node => node.getBoundingClientRect().toJSON())
  const actionBefore = await actionBox()
  await skip.press('Enter')
  await expect(invite).toHaveAttribute('data-typing', 'done')
  await expect(start).toBeEnabled()
  expect(await invite.boundingBox()).toEqual(before)
  expect(await actionBox()).toEqual(actionBefore)
  const typedLines = await invite.locator('p > span').evaluate(node => {
    const glyphs = [...node.children]
    return ['Привет', 'Вторая', 'Новый'].map(word => {
      const start = glyphs.findIndex((_, index) => glyphs.slice(index, index + word.length).map(glyph => glyph.textContent).join('') === word)
      return glyphs[start].getBoundingClientRect().top
    })
  })
  expect(typedLines[1] - typedLines[0]).toBeGreaterThan(0)
  expect(typedLines[2] - typedLines[1]).toBeCloseTo(2 * (typedLines[1] - typedLines[0]), 0)

  await page.reload()
  await expect(invite).toHaveAttribute('data-typing', 'done')
  await expect(skip).toHaveCount(0)
  await page.clock.runFor(1)
  await start.click()
  const bubble = page.locator('.cat-bubble')
  await expect(bubble).toHaveText(copy)
  await expect(bubble).toHaveCSS('white-space', 'pre-line')
  await expect(bubble.locator('b')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('записка и поздравление сохраняют размеры, отменяют незавершённую печать и запоминают прочитанное', async ({ page, isMobile }, info) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 })
  const epoch = Date.UTC(2027, 0, 1)
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(epoch + 1000)
  await page.goto('./')
  await restore(page, 'note')
  const note = page.getByRole('button', { name: texts.hotspots.papers })
  const dialog = page.getByRole('dialog')
  const paper = dialog.locator('.parchment-sheet')
  const noteAction = dialog.locator('.typing-action')
  const skip = page.getByRole('button', { name: texts.ui.skipTyping })
  const close = dialog.getByRole('button', { name: texts.ui.close })
  const size = () => dialog.evaluate(node => ({ width: node.clientWidth, height: node.clientHeight }))
  const openNote = async () => {
    await expect(note).toBeEnabled()
    await page.clock.runFor(1)
    await note.click()
  }
  await openNote()
  await expect(paper).toHaveAttribute('data-typing', 'active')
  await expect(noteAction).toBeDisabled()
  // Give clicks after a dialog mounts a later timestamp than Vue's new handlers.
  await page.clock.runFor(1)
  await close.click()
  await page.clock.runFor(2500)
  await expect(dialog).toHaveCount(0)
  await openNote()
  await expect(paper).toHaveAttribute('data-typing', 'active')
  const noteSize = await size()
  await page.clock.runFor(1)
  if (isMobile) await skip.tap()
  else await skip.click()
  await expect(noteAction).toBeEnabled()
  expect(await size()).toEqual(noteSize)
  await screenshot(page, info, 'note-typed')
  await noteAction.click()
  await page.reload()
  await openNote()
  await expect(paper).toHaveAttribute('data-typing', 'done')
  await expect(noteAction).toBeEnabled()
  await page.clock.runFor(1)
  await close.click()

  await restore(page, 'reveal', true)
  const letter = dialog.locator('.gift-letter')
  const giftAction = dialog.locator('.typing-action')
  await expect(letter).toHaveAttribute('data-typing', 'active')
  await expect(giftAction).toBeDisabled()
  const giftSize = await size()
  await page.clock.runFor(2350)
  await expect(letter).toHaveAttribute('data-typing', 'done')
  await expect(giftAction).toBeEnabled()
  expect(await size()).toEqual(giftSize)
  await expect(letter.locator('p')).toHaveText(texts.finale.congratulation.slice())
  await screenshot(page, info, 'congratulation-typed')
  await giftAction.click()
  const preview = dialog.locator('.certificate-viewport img')
  await expect(preview).toBeVisible()
  await preview.evaluate(image => (image as HTMLImageElement).decode())
  await screenshot(page, info, 'certificate-window')
  await page.clock.runFor(1)
  await close.click()
  await expect(giftAction).toBeFocused()
  await expect(letter).toHaveAttribute('data-typing', 'done')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width)
})

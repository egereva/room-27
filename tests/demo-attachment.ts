import { expect, type Locator, type Page } from '@playwright/test'
import { texts } from '../app/data/texts'

export const demoAttachment = (scope: Page | Locator) => scope.getByRole('button', { name: texts.finale.download, exact: true })

export async function useBrowserDownload(page: Page) {
  // Exercise the file download when a system sharing target is unavailable.
  await page.addInitScript(() => { navigator.canShare = () => false })
}

export async function finishGiftSearch(page: Page) {
  await expect(page.locator('.gift-search')).toBeVisible()
  await page.clock.fastForward(18000)
  await expect(page.locator('.gift-search')).toBeVisible()
  await page.clock.fastForward(2000)
  await expect(demoAttachment(page)).toBeEnabled()
}

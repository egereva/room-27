import type { Locator, Page } from '@playwright/test'
import { texts } from '../app/data/texts'

export const demoAttachment = (scope: Page | Locator) => scope.getByRole('button', { name: texts.finale.download, exact: true })

export async function useBrowserDownload(page: Page) {
  // Exercise the file download when a system sharing target is unavailable.
  await page.addInitScript(() => { navigator.canShare = () => false })
}

import type { Page } from '@playwright/test'

export async function arrangePlate(page: Page, correct: boolean) {
  const [first, second] = [page.getByRole('slider').nth(0), page.getByRole('slider').nth(1)]
  await first.press('Home')
  await second.press(correct ? 'Home' : 'End')
  if (correct) await second.press('ArrowRight')
  await first.press('ArrowRight')
}

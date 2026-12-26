import type { Page } from '@playwright/test';

/** Opens the home page and reports whether the placeholder page is showing. */
export async function isUnderConstruction(page: Page): Promise<boolean> {
  await page.goto('/');
  await page.getByRole('heading', { level: 1 }).waitFor();
  return (await page.locator('[data-under-construction]').count()) > 0;
}

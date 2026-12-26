import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { isUnderConstruction } from './site-mode';

test.describe('under construction', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!(await isUnderConstruction(page)), 'The full site is live');
  });

  test('every URL shows only the placeholder page', async ({ page }) => {
    for (const path of ['/', '/activism/childhood-lead-action-project', '/no-such-page']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Under construction');
      await expect(page.getByRole('banner')).toHaveCount(0);
      await expect(page.getByRole('contentinfo')).toHaveCount(0);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    }
  });

  test('has no detectable WCAG A/AA violations', async ({ page }) => {
    test.skip(test.info().project.name === 'firefox', 'axe-core crashes Firefox');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

import { expect, test } from '@playwright/test';

test('the speed page finishes', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('./bench.html');
  const done = { timeout: 180_000 };
  await expect(page.getByText(/^Model loaded in /)).toBeVisible(done);
  await expect(page.getByText(/^Matches the original: yes \(worst difference /)).toBeVisible(done);
  await expect(page.getByText(/^Median per position, 21 levels: /)).toBeVisible(done);
  await expect(page.getByText(/^Downloaded: /)).toBeVisible(done);
});

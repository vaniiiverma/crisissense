import { expect, test } from '@playwright/test';

test('intake, inspect evidence, verify and persist an incident', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Command Center' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Report Intake' }).click();
  await page.getByLabel('Citizen message', { exact: true }).fill('At Durgachak Station, 4 people are trapped on the roof.');
  await page.getByRole('button', { name: 'Analyze reports' }).click();
  await expect(page.getByRole('heading', { name: 'Command Center' })).toBeVisible();
  await page.getByRole('searchbox').fill('Durgachak Station');
  await page.locator('.incident-row').filter({ hasText: 'People trapped' }).click();
  const desk = page.getByRole('dialog');
  await desk.getByRole('button', { name: /People affected/ }).click();
  await expect(desk.locator('mark')).toContainText('4 people');
  await desk.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(desk.getByText('Reviewed and location verified')).toBeVisible();
  await desk.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Incident Map' }).click();
  await expect(page.getByRole('button', { name: /Durgachak Station/ })).toBeVisible();
});

test('replay is isolated and the mobile workflow fits the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('main').getByRole('button', { name: 'Simulate Night' }).click();
  await page.getByLabel('Force analysis outage').check();
  await page.getByRole('button', { name: 'Next report' }).click();
  await expect(page.getByText('1 / 14 reports')).toBeVisible();
  await page.getByRole('button', { name: 'Open priority queue' }).click();
  await expect(page.locator('.incident-row')).toHaveCount(1);
  await page.locator('.incident-row').first().click();
  await expect(page.getByRole('dialog').getByText('Rule-based fallback')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('report text renders as text and a keyboard-accessible locale switch updates navigation', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  await page.getByRole('main').getByRole('button', { name: 'Report Intake' }).click();
  await page.getByLabel('Citizen message', { exact: true }).fill('Ward 12: 9 people trapped. <script>example</script>');
  await page.getByRole('button', { name: 'Analyze reports' }).click();
  await page.getByRole('searchbox').fill('Ward 12');
  await page.locator('.incident-row').click();
  const evidence = page.locator('.evidence-quote');
  await expect(evidence).toContainText('<script>example</script>');
  await expect(evidence.locator('script')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByLabel('Interface language').selectOption('bn');
  await expect(page.getByRole('heading', { name: 'কমান্ড সেন্টার' })).toBeVisible();
});

test('bulk intake, operator correction and rejection preserve source evidence', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('button', { name: 'Report Intake' }).click();
  await page.getByRole('button', { name: 'Bulk reports' }).click();
  await page.getByLabel('Citizen messages', { exact: true }).fill('Ward 71: 2 people trapped.\nSector 91 road is blocked.');
  await page.getByRole('button', { name: 'Analyze reports' }).click();
  await page.getByRole('searchbox').fill('Ward 71');
  await page.locator('.incident-row').click();
  const desk = page.getByRole('dialog');
  await desk.getByRole('button', { name: 'Edit', exact: true }).click();
  await desk.getByLabel('Location', { exact: true }).fill('Relief Camp 3');
  await desk.getByRole('combobox', { name: 'Reported condition', exact: true }).selectOption('all_clear');
  await desk.getByRole('button', { name: 'Save corrections' }).click();
  await expect(desk.getByRole('heading', { name: 'All-clear update' })).toBeVisible();
  await expect(desk.locator('.evidence-quote')).toHaveText('Ward 71: 2 people trapped.');
  await desk.getByRole('button', { name: 'Reject', exact: true }).click();
  await desk.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('.incident-row')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: /Verification Desk/ }).click();
  await page.getByRole('button', { name: 'Rejected', exact: true }).click();
  await expect(page.locator('.incident-row')).toContainText('Relief Camp 3');
});

test('retains every input with provisional triage when the API returns a partial batch', async ({ page }) => {
  await page.route('**/api/analyze', async route => {
    const response = await route.fetch();
    const result = await response.json();
    await route.fulfill({ response, json: { ...result, reports: result.reports.slice(0, 1) } });
  });

  await page.goto('/');
  await page.getByRole('main').getByRole('button', { name: 'Report Intake' }).click();
  await page.getByRole('button', { name: 'Bulk reports' }).click();
  await page.getByLabel('Citizen messages', { exact: true }).fill('Ward 71: 2 people trapped.\nSector 91 road is blocked.');
  await page.getByRole('button', { name: 'Analyze reports' }).click();

  await expect(page.getByRole('status')).toContainText('Reports retained with provisional triage');
  await expect(page.locator('.incident-row').filter({ hasText: 'Ward 71' })).toBeVisible();
  await expect(page.locator('.incident-row').filter({ hasText: 'Sector 91' })).toBeVisible();
});

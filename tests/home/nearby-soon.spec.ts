import { test, expect } from '@playwright/test';

const API_BASE = process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:5001/api';

test.describe('主頁附近即將有空', () => {
  test('section 出現於搜尋下方', async ({ page }) => {
    await page.goto('/');
    const section = page.locator('#nearby-soon');
    await expect(section).toBeVisible({ timeout: 30_000 });
    await expect(section.getByRole('heading')).toBeVisible();
  });

  test('API nearby-soon 回傳正確形狀', async ({ request }) => {
    const res = await request.get(
      `${API_BASE}/platform/search/nearby-soon?horizonHours=2&duration=60`
    );
    expect(res.ok()).toBeTruthy();
    const json = await res.json();
    expect(json).toHaveProperty('byStore');
    expect(Array.isArray(json.byStore)).toBeTruthy();
    expect(json).toHaveProperty('meta');
    expect(json.meta).toHaveProperty('scannedSlots');
    expect(json.query).toHaveProperty('horizonHours');
  });
});

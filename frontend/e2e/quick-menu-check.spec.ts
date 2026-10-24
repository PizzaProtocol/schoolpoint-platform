import { expect, test } from '@playwright/test';
const BASE = 'http://localhost:3000';
const API = 'http://localhost:8080';
const CREDS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' };

test('quick audio menu visibility', async ({ page }) => {
  const resp = await page.request.post(`${API}/api/v1/identity/login`, { data: CREDS, headers: { 'Content-Type': 'application/json' } });
  const data = await resp.json();
  await page.goto(`${BASE}/login`);
  await page.evaluate(({ token, user }) => {
    localStorage.setItem('sp.auth.access-token.v1', token);
    localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
  }, { token: data.accessToken, user: data.user });
  await page.goto(`${BASE}/content/topics/752/lessons/771/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  // Search for any button containing text "Аудио" inside nav/sidebar
  const audioBtn = page.locator('nav button, nav [role="button"]').filter({ hasText: /Аудио/i }).first();
  await audioBtn.waitFor({ state: 'visible', timeout: 10000 });
  await audioBtn.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'audio-menu-check.png', fullPage: true });
  // Check for menu
  const menuExists = await page.getByRole('menu').count();
  console.log('MENU_COUNT:', menuExists);
  expect(menuExists).toBeGreaterThan(0);
});

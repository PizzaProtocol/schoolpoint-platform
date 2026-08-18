import { test, expect } from '@playwright/test';
test('count blocks at each step', async ({ page }) => {
  const dump = async (label: string) => {
    const doc = await page.evaluate(() => document.querySelectorAll('[data-canvas-block]').length);
    const layout = await page.evaluate(() => localStorage.getItem('sp.lesson-editor.layout.v1.424242'));
    console.log(`[count] ${label}: dom=${doc} layout=${layout}`);
  };
  await page.goto('/e2e/lesson-editor-smoke.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  await dump('after reload');
  await page.getByRole('button', { name: /Добавить/ }).click();
  await dump('after add click');
  await page.getByRole('menuitem', { name: /Текст/ }).click();
  await dump('after Text menu click');
  await page.waitForTimeout(500);
  await dump('after +500ms');
  await page.keyboard.type('Long text content for the resize regression check', { delay: 5 });
  await dump('after typing');
  await page.keyboard.press('Escape');
  await dump('after Escape');
  await page.waitForTimeout(400);
  await dump('after +400ms');
  expect(true).toBe(true);
});

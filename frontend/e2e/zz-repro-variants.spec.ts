import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const LESSON_ID = 424242;
const STORAGE_DRAWINGS_KEY = `sp.lesson-editor.drawings.v1.${LESSON_ID}`;

test.describe('REPRO variants: second stroke', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Карандаш' }).click();
    await expect(page.locator('[data-pencil-active]')).toBeVisible({ timeout: 5000 });
  });

  async function storedCount(page: Page): Promise<number> {
    return page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? 0 : (JSON.parse(raw) as unknown[]).length;
    }, STORAGE_DRAWINGS_KEY);
  }

  test('V1: second stroke starts EXACTLY on the first ink', async ({ page }) => {
    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('no react-flow');
    const from = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.4 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 120, from.y + 60, { steps: 10 });
    await page.mouse.up();

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    // click on the middle of the ink line
    const mid = { x: from.x + 60, y: from.y + 30 };
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x + 40, mid.y + 30, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    console.log('V1 drawing count', await drawing.count(), 'stored', await storedCount(page));
    expect(await drawing.count()).toBe(2);
  });

  test('V2: rapid consecutive strokes (no wait between)', async ({ page }) => {
    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('no react-flow');
    const from = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.4 };

    async function stroke(sx: number, sy: number) {
      await page.mouse.move(from.x + sx, from.y + sy);
      await page.mouse.down();
      await page.mouse.move(from.x + sx + 40, from.y + sy + 20, { steps: 6 });
      await page.mouse.up();
    }

    await stroke(0, 0);
    await stroke(10, 10); // immediately after, no awaits except mouse
    await stroke(-60, -60);
    await page.waitForTimeout(300);

    console.log('V2 drawing count', await page.locator('[data-canvas-block="drawing"]').count(), 'stored', await storedCount(page));
    expect(await page.locator('[data-canvas-block="drawing"]').count()).toBe(3);
  });

  test('V3: third stroke after two existing', async ({ page }) => {
    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('no react-flow');
    const from = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.4 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 120, from.y + 60, { steps: 10 });
    await page.mouse.up();
    await page.mouse.move(from.x - 60, from.y - 60);
    await page.mouse.down();
    await page.mouse.move(from.x - 60 + 120, from.y - 60 + 60, { steps: 10 });
    await page.mouse.up();

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(2, { timeout: 5000 });

    // third stroke in a free area
    await page.mouse.move(from.x, from.y - 160);
    await page.mouse.down();
    await page.mouse.move(from.x + 50, from.y - 140, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    console.log('V3 drawing count', await drawing.count(), 'stored', await storedCount(page));
    expect(await drawing.count()).toBe(3);
  });
});

import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const LESSON_ID = 424242;
const STORAGE_DRAWINGS_KEY = `sp.lesson-editor.drawings.v1.${LESSON_ID}`;

test.describe('REPRO: second stroke inside existing drawing bounds', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  async function storedDrawings(page: Page): Promise<unknown[]> {
    return page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? [] : (JSON.parse(raw) as unknown[]);
    }, STORAGE_DRAWINGS_KEY);
  }

  test('stroke2 starting INSIDE the first drawing bounds', async ({ page }) => {
    await page.getByRole('button', { name: 'Карандаш' }).click();
    await expect(page.locator('[data-pencil-active]')).toBeVisible({ timeout: 5000 });

    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('no react-flow');
    const from = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.4 };
    const to = { x: from.x + 120, y: from.y + 60 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const box = await drawing.boundingBox();
    if (!box) throw new Error('no drawing box');

    // click empty space INSIDE the drawing node bounds (near its top-left corner)
    const inside = { x: box.x + 8, y: box.y + 8 };
    console.log('DRAWING BOX', JSON.stringify(box), 'CLICK AT', JSON.stringify(inside));
    await page.mouse.move(inside.x, inside.y);
    await page.mouse.down();
    await page.mouse.move(inside.x + 40, inside.y + 30, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);

    console.log('DRAWING COUNT', await drawing.count(), 'STORED', JSON.stringify(await storedDrawings(page)));
    expect(await drawing.count()).toBe(2);
  });
});

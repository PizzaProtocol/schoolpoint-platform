import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser regression for the artificial TEXT-node width cap:
 * the resize handle stopped at the old hard-coded `maxWidth` (1200 flow
 * units) even though the canvas viewport is unlimited.
 *
 * Scenario:
 *   Add → Текст → type → Escape → grab the bottom-right corner handle →
 *   drag far beyond the old cap → the stored width MUST exceed 1200 (the
 *   previous clamp) → drag further → the width MUST keep growing (no clamp
 *   to the old value) → reload → the size must be restored.
 *   The lesson document (AST) stays untouched — only the layout overlay
 *   carries width/height.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';
/** The old artificial cap that must never come back. */
const OLD_ARTIFICIAL_MAX_WIDTH = 1200;

test.describe('Lesson editor — TEXT node horizontal resize (beyond the old artificial max)', () => {
  // A wide enough viewport keeps the grown node's corner handle reachable
  // for the second drag (no zoom dance needed).
  test.use({ viewport: { width: 3200, height: 1200 } });
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));

    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  async function addTextBlock(page: Page): Promise<ReturnType<Page['locator']>> {
    await page.getByRole('button', { name: /Добавить/ }).click();
    await page.getByRole('menuitem', { name: /Текст/ }).click();
    const node = page.locator('[data-canvas-block="text"]');
    await expect(node).toBeVisible();
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    return node;
  }

  async function storedLayout(page: Page): Promise<{ x?: number; y?: number; width?: number; height?: number }> {
    return page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (raw == null) return {};
      const entries = Object.values(JSON.parse(raw) as Record<string, unknown>)[0] as Record<string, unknown>;
      return {
        ...(typeof entries.x === 'number' && { x: entries.x }),
        ...(typeof entries.y === 'number' && { y: entries.y }),
        ...(typeof entries.width === 'number' && { width: entries.width }),
        ...(typeof entries.height === 'number' && { height: entries.height }),
      };
    }, STORAGE_LAYOUT_KEY);
  }

  test('corner resize grows far beyond the old 1200 cap, keeps growing, survives reload', async ({ page }) => {
    const node = await addTextBlock(page);
    await page.keyboard.type('Long text content for the resize regression check', { delay: 5 });
    // Exit editing: selection is kept (Task 4.1), so the corner handle appears.
    await page.keyboard.press('Escape');

    const handle = page.locator('.text-node-resize-handle').first();
    await expect(handle).toBeVisible({ timeout: 5000 });
    const hb = await handle.boundingBox();
    if (!hb) throw new Error('resize handle not measurable');
    const nodeBefore = await node.boundingBox();
    if (!nodeBefore) throw new Error('node not measurable');
    const initialWidth = nodeBefore.width;

    // Drag 1: far beyond the old artificial cap (width delta ~1400 flow px at zoom 1).
    const drag1 = 1400;
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + hb.width / 2 + drag1, hb.y + hb.height / 2 + 400, { steps: 25 });
    await page.mouse.up();
    await page.waitForTimeout(250);

    const afterDrag1 = await storedLayout(page);
    expect(afterDrag1.width, `width must exceed the old ${OLD_ARTIFICIAL_MAX_WIDTH} cap`).toBeGreaterThan(
      OLD_ARTIFICIAL_MAX_WIDTH,
    );
    expect(afterDrag1.width).toBeGreaterThanOrEqual(Math.round(initialWidth + drag1) - 20);
    expect(afterDrag1.height).toBeGreaterThan(60);

    // Drag 2: the width must keep growing — never clamped to the old value.
    // The wrapper adopts the new size asynchronously, so wait until the corner
    // handle actually moved to its new (bottom-right) position before grabbing.
    await expect
      .poll(async () => (await handle.boundingBox())?.x ?? 0, { timeout: 5000 })
      .toBeGreaterThan((hb?.x ?? 0) + 200);
    const hb2 = await handle.boundingBox();
    if (!hb2) throw new Error('resize handle not measurable after drag 1');
    await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb2.x + hb2.width / 2 + 300, hb2.y + hb2.height / 2 + 150, { steps: 15 });
    await page.mouse.up();
    await page.waitForTimeout(250);

    const afterDrag2 = await storedLayout(page);
    expect(afterDrag2.width).toBeGreaterThan(afterDrag1.width ?? 0);
    expect(afterDrag2.width).toBeGreaterThan(OLD_ARTIFICIAL_MAX_WIDTH);

    // The document/AST never learns about the size (layout overlay only).
    const documentPayload = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (raw == null) return null;
      const payload = JSON.parse(raw) as { blocks?: Record<string, unknown>[] };
      return payload.blocks?.[0] ?? null;
    }, STORAGE_DOCUMENT_KEY);
    expect(documentPayload?.width).toBeUndefined();
    expect(documentPayload?.height).toBeUndefined();

    // Reload: the stored width is restored onto the canvas.
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    const restored = page.locator('[data-canvas-block="text"]');
    await expect(restored).toBeVisible();
    const restoredBox = await restored.boundingBox();
    if (!restoredBox) throw new Error('node not measurable after reload');
    expect(restoredBox.width).toBeGreaterThan(OLD_ARTIFICIAL_MAX_WIDTH);
  });
});
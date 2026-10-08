import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser regression for Interactive-PDF /edit DESIGN field selection.
 *
 * Runs against the dev-only harness (e2e/pdf-field-design-forensics.html),
 * which mounts the REAL PdfPage — canvas + native pdf.js text layer +
 * annotation layers + PdfFieldOverlay — with state running through the REAL
 * editorReducer. Fields mirror to localStorage (standing in for the bulk-PUT
 * autosave), so reload proves the persisted document.
 *
 * The bug this guards: isolated widget tests passed while in a real browser
 * the native text layer (zIndex 1, pointerEvents auto) painted ABOVE the
 * DESIGN field overlay (no zIndex), so clicks never reached PdfFieldWidget
 * and selection — hence Delete/Backspace — never armed.
 */

async function gotoHarness(page: Page, mode?: string, expectedFieldCount = 3): Promise<void> {
  const url = mode ? `/e2e/pdf-field-design-forensics.html?mode=${mode}` : '/e2e/pdf-field-design-forensics.html';
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('[data-forensics-ready="true"]')).toBeAttached({ timeout: 30000 });
  await expect(page.locator('[data-field-id]')).toHaveCount(expectedFieldCount, { timeout: 15000 });
  // The native text layer must exist: without it the forensics is meaningless
  // (it is the element that used to cover the fields).
  await expect(page.locator('.react-pdf__Page__textContent')).toHaveCount(1, { timeout: 15000 });
}

async function fieldCenter(page: Page, fieldId: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-field-id="${fieldId}"]`).boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

async function hitAt(page: Page, x: number, y: number): Promise<{ tag: string; fieldId: string | null; inTextLayer: boolean }> {
  return page.evaluate(
    ([px, py]) => {
      const el = document.elementFromPoint(px, py) as HTMLElement | null;
      if (!el) return { tag: 'none', fieldId: null, inTextLayer: false };
      const host = el.closest?.('[data-field-id]');
      return {
        tag: el.tagName.toLowerCase(),
        fieldId: host?.getAttribute('data-field-id'),
        inTextLayer: el.closest?.('.react-pdf__Page__textContent') != null,
      };
    },
    [x, y] as const,
  );
}

async function selectedId(page: Page): Promise<string> {
  return (await page.locator('[data-forensics-ready="true"]').getAttribute('data-forensics-selected')) ?? '';
}

async function fieldIds(page: Page): Promise<string[]> {
  const raw = (await page.locator('[data-forensics-ready="true"]').getAttribute('data-forensics-field-ids')) ?? '';
  return raw === '' ? [] : raw.split(',');
}

test.describe('PDF DESIGN field selection — real Chromium pointer path', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  test('FORENSIC: elementFromPoint at field center hits the field widget, not the text layer', async ({ page }) => {
    await gotoHarness(page);
    const c = await fieldCenter(page, 'field-a');
    const hit = await hitAt(page, c.x, c.y);
    expect(hit, 'pointer must land on the field widget (text layer must not cover it)').toMatchObject({
      fieldId: 'field-a',
      inTextLayer: false,
    });
  });

  test('click unselected field selects it with visual highlight and does not move it', async ({ page }) => {
    await gotoHarness(page);
    const before = await page.locator('[data-field-id="field-a"]').boundingBox();
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect
      .poll(async () => selectedId(page), { timeout: 5000 })
      .toBe('field-a');
    // existing selection styling, unchanged by the fix
    await expect(page.locator('[data-field-id="field-a"]')).toHaveCSS('border', '2px solid rgb(25, 118, 210)');
    // first click selects only — geometry untouched
    const after = await page.locator('[data-field-id="field-a"]').boundingBox();
    expect(after?.x).toBe(before?.x);
    expect(after?.y).toBe(before?.y);
  });

  test('click B after A switches selection A -> B', async ({ page }) => {
    await gotoHarness(page);
    const ca = await fieldCenter(page, 'field-a');
    await page.mouse.click(ca.x, ca.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-a');
    const cb = await fieldCenter(page, 'field-b');
    await page.mouse.click(cb.x, cb.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-b');
    await expect(page.locator('[data-field-id="field-b"]')).toHaveCSS('border', '2px solid rgb(25, 118, 210)');
  });

  test('selected + Delete removes only the selected field and it stays gone after reload', async ({ page }) => {
    await gotoHarness(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-a');

    await page.keyboard.press('Delete');
    await expect(page.locator('[data-field-id]')).toHaveCount(2, { timeout: 5000 });
    expect(await fieldIds(page)).toEqual(['field-b', 'field-imp']);

    // persisted mirror (bulk-PUT stand-in) round-trip: deleted field never returns
    await page.reload();
  await expect(page.locator('[data-forensics-ready="true"]')).toBeAttached({ timeout: 30000 });
    await expect(page.locator('[data-field-id]')).toHaveCount(2, { timeout: 15000 });
    expect(await fieldIds(page)).toEqual(['field-b', 'field-imp']);
  });

  test('selected + Backspace removes only the selected field', async ({ page }) => {
    await gotoHarness(page);
    const c = await fieldCenter(page, 'field-b');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-b');

    await page.keyboard.press('Backspace');
    await expect(page.locator('[data-field-id]')).toHaveCount(2, { timeout: 5000 });
    expect(await fieldIds(page)).toEqual(['field-a', 'field-imp']);
  });

  test('Delete with no selection removes nothing', async ({ page }) => {
    await gotoHarness(page);
    expect(await selectedId(page)).toBe('');
    await page.keyboard.press('Delete');
    await page.waitForTimeout(300);
    await expect(page.locator('[data-field-id]')).toHaveCount(3);
  });

  test('drag on the selected field moves it; other fields stay', async ({ page }) => {
    await gotoHarness(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-a');

    const beforeB = await page.locator('[data-field-id="field-b"]').boundingBox();
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 80, c.y + 50, { steps: 12 });
    await page.mouse.up();
    await expect
      .poll(async () => (await page.locator('[data-field-id="field-a"]').boundingBox())?.x, { timeout: 5000 })
      .toBeGreaterThan(c.x - 110 + 40);
    const afterB = await page.locator('[data-field-id="field-b"]').boundingBox();
    expect(afterB?.x).toBe(beforeB?.x);
    expect(afterB?.y).toBe(beforeB?.y);
    expect(await fieldIds(page)).toEqual(['field-a', 'field-b', 'field-imp']);
  });

  test('SE resize handle on the selected field resizes it', async ({ page }) => {
    await gotoHarness(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-a');

    const handle = page.locator('[data-field-id="field-a"] [data-resize-handle="se"]');
    await expect(handle).toBeVisible();
    const before = await page.locator('[data-field-id="field-a"]').boundingBox();
    const hb = await handle.boundingBox();
    expect(hb).not.toBeNull();
    await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + hb!.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb!.x + hb!.width / 2 + 60, hb!.y + hb!.height / 2 + 40, { steps: 10 });
    await page.mouse.up();
    await expect
      .poll(async () => (await page.locator('[data-field-id="field-a"]').boundingBox())?.width, { timeout: 5000 })
      .toBeGreaterThan((before?.width ?? 0) + 20);
  });

  test('imported AcroForm field: no delete/move/resize affordances, Delete keeps it', async ({ page }) => {
    await gotoHarness(page);
    const c = await fieldCenter(page, 'field-imp');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => selectedId(page), { timeout: 5000 }).toBe('field-imp');

    await expect(page.locator('[data-field-id="field-imp"] [data-testid="pdf-field-delete"]')).toHaveCount(0);
    await expect(page.locator('[data-field-id="field-imp"] [data-testid="pdf-field-move"]')).toHaveCount(0);
    await expect(page.locator('[data-field-id="field-imp"] [data-resize-handle]')).toHaveCount(0);

    await page.keyboard.press('Delete');
    await page.waitForTimeout(300);
    await expect(page.locator('[data-field-id]')).toHaveCount(3);
    expect(await fieldIds(page)).toContain('field-imp');
  });

  test('VIEW mode: no field widgets, no edit affordances, click does not select', async ({ page }) => {
    // VIEW renders no PdfFieldOverlay at all — fields are canvas-only.
    await gotoHarness(page, 'VIEW', 0);
    await expect(page.locator('[data-testid="pdf-field-delete"]')).toHaveCount(0);
    await expect(page.locator('[data-resize-handle]')).toHaveCount(0);
    const canvasBox = await page.locator('.react-pdf__Page__canvas').boundingBox();
    expect(canvasBox).not.toBeNull();
    await page.mouse.click(canvasBox!.x + canvasBox!.width / 2, canvasBox!.y + canvasBox!.height / 2);
    await page.waitForTimeout(300);
    expect(await selectedId(page)).toBe('');
  });
});

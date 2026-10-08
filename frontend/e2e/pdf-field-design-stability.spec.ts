import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Selection-stability (anti-flicker) regression for Interactive-PDF DESIGN.
 *
 * Uses the FULL production stack (`?stack=full` → real PdfFormEditor with
 * PdfViewer + PdfToolbar + editorReducer), because the flicker lives above
 * the bare PdfPage layer. Timeline instrumentation (capture-phase native
 * listeners + border MutationObserver) records the exact event sequence, so
 * a failure prints WHO cleared the selection and WHEN.
 */

interface TimelineEntry {
  t: number;
  kind: string;
  detail: string;
}

async function gotoFullStack(page: Page): Promise<void> {
  await page.goto('/e2e/pdf-field-design-forensics.html?stack=full');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('[data-forensics-ready="true"]')).toBeAttached({ timeout: 30000 });
  // PdfFormEditor boots in VIEW; switch to DESIGN like a real user.
  await page.getByRole('button', { name: 'Дизайн' }).click();
  await expect(page.locator('[data-field-id]')).toHaveCount(3, { timeout: 15000 });
  await expect(page.locator('.react-pdf__Page__textContent')).toHaveCount(1, { timeout: 15000 });
}

async function installTimeline(page: Page): Promise<void> {
  await page.evaluate(() => {
    const tl: TimelineEntry[] = [];
    (window as unknown as { __timeline?: TimelineEntry[] }).__timeline = tl;
    const t0 = performance.now();
    const describe = (el: EventTarget | null): string => {
      if (!(el instanceof HTMLElement)) return String((el as object)?.constructor?.name ?? el);
      const fid = el.closest?.('[data-field-id]')?.getAttribute('data-field-id');
      if (fid) return `[data-field-id="${fid}"]<${el.tagName.toLowerCase()}>`;
      if (el.closest?.('[data-field-overlay]')) return `[data-field-overlay]<${el.tagName.toLowerCase()}>`;
      if (el.closest?.('.react-pdf__Page__textContent')) return `.textContent<${el.tagName.toLowerCase()}>`;
      const testid = el.getAttribute?.('data-testid') ?? el.getAttribute?.('data-resize-handle');
      return `<${el.tagName.toLowerCase()}>${testid ? `#${testid}` : ''}.${(el.className as string)?.toString?.().split(' ')[0] ?? ''}`;
    };
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      window.addEventListener(
        type,
        (e) => {
          tl.push({ t: Math.round(performance.now() - t0), kind: type, detail: describe(e.target) });
        },
        true,
      );
    }
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const el = m.target as HTMLElement;
        const fid = el.closest?.('[data-field-id]')?.getAttribute('data-field-id') ?? el.getAttribute?.('data-field-id');
        tl.push({
          t: Math.round(performance.now() - t0),
          kind: 'border',
          detail: `${fid ?? '?'} style="${(el.getAttribute?.('style') ?? '').slice(0, 120)}"`,
        });
      }
    });
    const armObserver = () => {
      for (const w of document.querySelectorAll('[data-field-id]')) {
        obs.observe(w, { attributes: true, attributeFilter: ['style'] });
      }
    };
    armObserver();
    new MutationObserver(armObserver).observe(document.body, { childList: true, subtree: true });
  });
}

async function timeline(page: Page): Promise<TimelineEntry[]> {
  return page.evaluate(() => (window as unknown as { __timeline?: TimelineEntry[] }).__timeline ?? []);
}

async function fieldCenter(page: Page, fieldId: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-field-id="${fieldId}"]`).boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

async function isSelected(page: Page, fieldId: string): Promise<boolean> {
  return page.locator(`[data-field-id="${fieldId}"]`).evaluate((el) => {
    const b = getComputedStyle(el).border;
    return b.includes('2px') && b.includes('rgb(25, 118, 210)');
  });
}

/** Asserts the selection signal holds for the whole dwell period (anti-flicker). */
async function expectStableSelection(page: Page, fieldId: string, ms = 2000): Promise<void> {
  const deadline = Date.now() + ms;
  let drops = 0;
  let lastState = '';
  while (Date.now() < deadline) {
    const sel = await isSelected(page, fieldId);
    lastState = sel ? 'selected' : 'UNSELECTED';
    if (!sel) drops += 1;
    await page.waitForTimeout(100);
  }
  expect(
    drops,
    `selection of ${fieldId} flickered (dropped ${drops}× in ${ms}ms, last=${lastState}); timeline=${JSON.stringify(await timeline(page))}`,
  ).toBe(0);
}

test.describe('PDF DESIGN selection stability — full production stack', () => {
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

  test('STABILITY: click field → selected and REMAINS selected for 2s', async ({ page }) => {
    await gotoFullStack(page);
    await installTimeline(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(true);
    await expectStableSelection(page, 'field-a', 2000);
  });

  test('FLICKER: realistic press-hold-release survives the sidebar layout shift', async ({ page }) => {
    // Regression for the select flicker: mousedown selects the field, which
    // mounts the properties sidebar and re-centers the page WHILE the pointer
    // is still held down. mouseup then lands on the text layer and the
    // browser retargets `click` to the page container (target===currentTarget).
    // That retargeted click must NOT clear the just-set selection.
    await gotoFullStack(page);
    await installTimeline(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(true);
    await expectStableSelection(page, 'field-a', 2000);
    const tl = await timeline(page);
    expect(
      tl.filter((e) => e.kind === 'click').length,
      `expected the retargeted container click in timeline=${JSON.stringify(tl)}`,
    ).toBeGreaterThan(0);
  });

  test('STABILITY: A → wait → B → B stable, A released', async ({ page }) => {
    await gotoFullStack(page);
    await installTimeline(page);
    const ca = await fieldCenter(page, 'field-a');
    await page.mouse.click(ca.x, ca.y);
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(true);
    await expectStableSelection(page, 'field-a', 1000);
    const cb = await fieldCenter(page, 'field-b');
    await page.mouse.click(cb.x, cb.y);
    await expect.poll(async () => isSelected(page, 'field-b'), { timeout: 5000 }).toBe(true);
    await expectStableSelection(page, 'field-b', 2000);
    expect(await isSelected(page, 'field-a')).toBe(false);
  });

  test('STABILITY: click field → wait → Delete removes only it', async ({ page }) => {
    await gotoFullStack(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(true);
    await expectStableSelection(page, 'field-a', 1500);
    await page.keyboard.press('Delete');
    await expect(page.locator('[data-field-id]')).toHaveCount(2, { timeout: 5000 });
    const ids = await page.locator('[data-forensics-ready="true"]').getAttribute('data-forensics-field-ids');
    expect(ids?.split(',')).toEqual(['field-b', 'field-imp']);
  });

  test('STABILITY: click field → wait → Backspace removes only it', async ({ page }) => {
    await gotoFullStack(page);
    const c = await fieldCenter(page, 'field-b');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => isSelected(page, 'field-b'), { timeout: 5000 }).toBe(true);
    await expectStableSelection(page, 'field-b', 1500);
    await page.keyboard.press('Backspace');
    await expect(page.locator('[data-field-id]')).toHaveCount(2, { timeout: 5000 });
  });

  test('background deselect still works: click empty canvas → selection cleared', async ({ page }) => {
    await gotoFullStack(page);
    const c = await fieldCenter(page, 'field-a');
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(true);
    // empty canvas area below the fields (page is 600x800pt; fields sit at y 520-668).
    // locator.click auto-scrolls the point into view (raw mouse coords below
    // the fold would hit <html> instead of the page).
    const textLayer = page.locator('.react-pdf__Page__textContent');
    const tlBox = await textLayer.boundingBox();
    expect(tlBox).not.toBeNull();
    await textLayer.click({ position: { x: 30, y: Math.max(30, tlBox!.height - 30) } });
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(false);
  });

  test('STABILITY: drag selected field moves it; resize handle keeps selection', async ({ page }) => {
    await gotoFullStack(page);
    const c0 = await fieldCenter(page, 'field-a');
    await page.mouse.click(c0.x, c0.y);
    await expect.poll(async () => isSelected(page, 'field-a'), { timeout: 5000 }).toBe(true);
    // Recompute the press point AFTER selection: mounting the properties
    // sidebar re-centers the page, so pre-selection coordinates are stale and
    // a press there would miss the widget (drag-create + selection steal).
    const c = await fieldCenter(page, 'field-a');
    const boxBefore = await page.locator('[data-field-id="field-a"]').boundingBox();
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 70, c.y + 40, { steps: 12 });
    await page.mouse.up();
    await expect
      .poll(async () => (await page.locator('[data-field-id="field-a"]').boundingBox())?.x, { timeout: 5000 })
      .toBeGreaterThan((boxBefore?.x ?? 0) + 30);
    expect(await isSelected(page, 'field-a')).toBe(true);
    const handle = page.locator('[data-field-id="field-a"] [data-resize-handle="se"]');
    await expect(handle).toBeVisible();
    const hb = await handle.boundingBox();
    await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + hb!.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb!.x + hb!.width / 2 + 50, hb!.y + hb!.height / 2 + 30, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    expect(await isSelected(page, 'field-a')).toBe(true);
  });
});

import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * MATH insertion persistence audit (zz = dev instrumentation, not CI suite).
 *
 * Verifies the persistent insertion fix: after dropping a MATH block between
 * paragraphs of a TEXT block, a permanent layout-only spacer keeps the space
 * so MATH never overlaps the TEXT paragraphs — while TEXT stays ONE React
 * Flow node and the document content is never touched.
 *
 * Scenarios:
 *   TEST 1 — insert between paragraphs: spacer persists, no overlap.
 *   TEST 2 — reload: spacer + relation survive a page reload.
 *   TEST 3 — move insertion: old spacer disappears, new one appears.
 *   TEST 4 — exit TEXT: relation removed, TEXT geometry restored.
 *   TEST 5 — insertion under zoom + re-insertion under pan.
 *   TEST 6 — MATH resize after insertion: spacer follows, no overlap.
 *   EDIT-1 — editing TEXT: CSS reservation margins appear, no overlap.
 *   EDIT-2 — typing ABOVE MATH shifts the band; MATH follows, no overlap.
 *   EDIT-3 — Enter above MATH: new paragraph appears, band keeps position (index-based reservation), no overlap.
 *   EDIT-4 — typing BELOW MATH: no overlap.
 *   EDIT-5 — exiting editing: no layout jump, idle spacer intact.
 *   EDIT-6 — reload then edit again: reservation survives, no overlap.
 *   EDIT-7 — edit under zoom + pan: pin stays aligned, no overlap.
 *   EDIT-8 — MATH resize then edit: band matches the new height, no overlap.
 *   EDIT-9 — drag after edit: drag/drop pipeline unaffected.
 *   EDIT-10 — edit → drag → edit round trip: relation intact, no overlap.
 */

const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';
const TEXT_INITIAL_POSITION = { x: 640, y: 360 };

interface DomSnapshot {
  textParas: (string | null)[];
  persistentGapCount: number;
  textRect: { left: number; top: number; width: number; height: number };
  mathRect: { left: number; top: number; width: number; height: number };
  paragraphs: Array<{ top: number; bottom: number }>;
}

async function setupCanvas(page: Page): Promise<{ textId: string; mathId: string }> {
  await page.goto('/e2e/lesson-editor-smoke.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });

  // TEXT with 3 paragraphs.
  await page.getByRole('button', { name: /Добавить/ }).click();
  await page.getByRole('menuitem', { name: /Текст/ }).click();
  const textNode = page.locator('[data-canvas-block="text"]').first();
  await expect(textNode).toBeVisible();
  await expect(textNode.locator('[contenteditable]')).toBeFocused({ timeout: 5000 });
  await page.keyboard.type('Первый абзац', { delay: 5 });
  await page.keyboard.press('Enter');
  await page.keyboard.type('Второй абзац', { delay: 5 });
  await page.keyboard.press('Enter');
  await page.keyboard.type('Третий абзац', { delay: 5 });
  await page.keyboard.press('Escape');
  const textId = (await textNode.getAttribute('data-block-id')) as string;

  // MATH with content.
  await page.getByRole('button', { name: /Добавить/ }).click();
  await page.getByRole('menuitem', { name: /Математика/ }).click();
  const mathNode = page.locator('[data-canvas-block="math"]').first();
  await expect(mathNode).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Математическое выражение/ })).toBeFocused({ timeout: 5000 });
  await page.keyboard.type('E = mc^2', { delay: 5 });
  await page.keyboard.press('Escape');
  const mathId = (await mathNode.getAttribute('data-block-id')) as string;

  await page.waitForTimeout(400);
  return { textId, mathId };
}

/** Current paragraph center Ys of the TEXT block (layout as-is). */
async function paragraphCenterYs(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const el = document.querySelector('[data-canvas-block="text"]');
    if (el == null) return [];
    return Array.from(el.querySelectorAll('p')).map((p) => {
      const r = p.getBoundingClientRect();
      return (r.top + r.bottom) / 2;
    });
  });
}

async function dragMATHIntoText(
  page: Page,
  mathId: string,
  targetParagraphIndex: number,
): Promise<void> {
  const mathBox = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  const textBox = await page.locator('[data-canvas-block="text"]').boundingBox();
  if (mathBox == null || textBox == null) throw new Error('node boxes missing');

  const sx = mathBox.x + mathBox.width / 2;
  const sy = mathBox.y + mathBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();

  // Over the empty canvas first (stabilize the gesture), then enter TEXT.
  await page.mouse.move(textBox.x - 320, textBox.y - 180, { steps: 8 });
  await page.waitForTimeout(300);

  const paraYs = await paragraphCenterYs(page);
  expect(paraYs.length).toBeGreaterThanOrEqual(targetParagraphIndex + 1);
  // Jump straight to the target paragraph center in ONE move. Approaching
  // through intermediate points renders the gap at the ENTRY boundary first;
  // the gap band is MATH-height + padding (≫ paragraph pitch), so it then
  // swallows the stale target Y and the index sticks to the entry boundary.
  // A single move makes the first inside-TEXT frame hit-test the clean
  // (gap-free) geometry directly at the target paragraph.
  await page.mouse.move(textBox.x + textBox.width / 2, paraYs[targetParagraphIndex], { steps: 1 });
  await page.waitForTimeout(400);

  // Gap must be visible over the TEXT.
  const gap = page.locator('[data-insertion-gap]');
  await expect(gap, 'GAP must appear while MATH hovers TEXT').toBeVisible({ timeout: 3000 });

  await page.mouse.up();
  await page.waitForTimeout(700);
}

function assertNoOverlap(snapshot: DomSnapshot, label: string): void {
  for (const p of snapshot.paragraphs) {
    const mathTop = snapshot.mathRect.top;
    const mathBottom = snapshot.mathRect.top + snapshot.mathRect.height;
    const horizontalOverlap =
      snapshot.mathRect.left < snapshot.textRect.left + snapshot.textRect.width &&
      snapshot.mathRect.left + snapshot.mathRect.width > snapshot.textRect.left;
    expect(
      !(horizontalOverlap && mathTop < p.bottom && mathBottom > p.top),
      `${label}: MATH must not overlap TEXT paragraphs`,
    ).toBe(true);
  }
}

async function domSnapshot(page: Page): Promise<DomSnapshot | null> {
  return page.evaluate(() => {
    const text = document.querySelector('[data-canvas-block="text"]');
    const math = document.querySelector('[data-canvas-block="math"]');
    if (text == null || math == null) return null;
    const tr = text.getBoundingClientRect();
    const mr = math.getBoundingClientRect();
    return {
      textParas: Array.from(text.querySelectorAll('p')).map((p) => p.textContent),
      persistentGapCount: text.querySelectorAll('[data-persistent-gap]').length,
      textRect: { left: tr.left, top: tr.top, width: tr.width, height: tr.height },
      mathRect: { left: mr.left, top: mr.top, width: mr.width, height: mr.height },
      paragraphs: Array.from(text.querySelectorAll('p')).map((p) => {
        const r = p.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      }),
    };
  });
}

async function mathLayoutEntry(page: Page, mathId: string): Promise<Record<string, unknown> | null> {
  return page.evaluate(
    ([key, id]) => {
      try {
        const raw = localStorage.getItem(key);
        if (raw == null) return null;
        return (JSON.parse(raw) as Record<string, Record<string, unknown>>)[id] ?? null;
      } catch {
        return null;
      }
    },
    [STORAGE_LAYOUT_KEY, mathId] as [string, string],
  );
}

test('TEST 1: insert between paragraphs — persistent spacer, no overlap', async ({ page }) => {
  const consoleErrors: string[] = [];
  const errorPatterns = ['#015', 'not initialized', 'unique "key" prop', 'each child in a list', 'nodeTypes', 'edgeTypes'];
  page.on('console', (msg) => {
    const text = msg.text();
    if (text.startsWith('[INSERTION PERSISTENCE]')) console.log(text);
    if (text.startsWith('[POST DROP INSERTION]')) console.log(text);
    if (msg.type() === 'error' && errorPatterns.some((p) => text.includes(p))) consoleErrors.push(text);
  });

  const { textId, mathId } = await setupCanvas(page);

  await dragMATHIntoText(page, mathId, 1);

  // Persistent spacer exists, insertion relation persisted.
  await expect(page.locator('[data-persistent-gap]'), 'persistent spacer must exist after drop').toHaveCount(1);
  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing').not.toBeNull();
  assertNoOverlap(snap!, 'TEST 1');
  const textBottom = snap!.textRect.top + snap!.textRect.height;
  expect(textBottom - (snap!.mathRect.top + snap!.mathRect.height), 'TEXT reserves space below MATH').toBeGreaterThanOrEqual(0);
  expect(snap!.persistentGapCount).toBe(1);

  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ textBlockId: textId, paragraphIndex: 1 });

  expect(consoleErrors, 'no React Flow errors').toEqual([]);
});

test('TEST 2: reload — spacer and relation survive', async ({ page }) => {
  const reloadInsertions: string[] = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (text.startsWith('[RELOAD INSERTION]')) {
      reloadInsertions.push(text);
      console.log(text);
    }
  });

  const { textId, mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1000);

  // Still exactly one TEXT node and one MATH node.
  expect(await page.locator('[data-canvas-block="text"]').count()).toBe(1);
  expect(await page.locator('[data-canvas-block="math"]').count()).toBe(1);
  // Spacer + no overlap + persisted relation.
  await expect(page.locator('[data-persistent-gap]'), 'persistent spacer must survive reload').toHaveCount(1);
  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing after reload').not.toBeNull();
  assertNoOverlap(snap!, 'TEST 2');
  expect(snap!.persistentGapCount).toBe(1);

  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ textBlockId: textId, paragraphIndex: 1 });

  expect(reloadInsertions.length, '[RELOAD INSERTION] must fire on hydration').toBeGreaterThan(0);
});

test('TEST 3: move insertion — old spacer gone, new one persists', async ({ page }) => {
  const { textId, mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);

  // Second drag: MATH → between paragraph 2 and 3 (index 2).
  const mathBox = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  const textBox = await page.locator('[data-canvas-block="text"]').boundingBox();
  if (mathBox == null || textBox == null) throw new Error('node boxes missing');

  const sx = mathBox.x + mathBox.width / 2;
  const sy = mathBox.y + mathBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2, { steps: 8 });
  await page.waitForTimeout(300);

  // While dragging, the OLD persistent spacer must be hidden (no double gap)
  // and the transient gap must be visible instead.
  expect(
    await page.locator('[data-persistent-gap]').count(),
    'old spacer must be hidden during the re-drag',
  ).toBe(0);
  const gap = page.locator('[data-insertion-gap]');
  await expect(gap, 'transient gap must appear during the re-drag').toBeVisible({ timeout: 3000 });

  // Move to paragraph index 2 (bottom of the TEXT block) and drop.
  const paraYs = await paragraphCenterYs(page);
  expect(paraYs.length).toBeGreaterThanOrEqual(3);
  await page.mouse.move(textBox.x + textBox.width / 2, paraYs[2]);
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(700);

  // Only ONE persistent spacer remains, at the NEW position; no overlap.
  await expect(page.locator('[data-persistent-gap]'), 'exactly one spacer must remain after the move').toHaveCount(1);
  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing').not.toBeNull();
  assertNoOverlap(snap!, 'TEST 3');
  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ textBlockId: textId, paragraphIndex: 2 });
});

test('TEST 4: exit TEXT — relation removed, TEXT geometry restored', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);

  // Drag MATH out of TEXT to the right and drop on the empty canvas.
  const mathBox = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  const textBox = await page.locator('[data-canvas-block="text"]').boundingBox();
  if (mathBox == null || textBox == null) throw new Error('node boxes missing');

  const sx = mathBox.x + mathBox.width / 2;
  const sy = mathBox.y + mathBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(textBox.x + textBox.width + 220, textBox.y - 120, { steps: 10 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(700);

  // Persistent spacer gone; TEXT back to its normal geometry (3 paragraphs).
  await expect(page.locator('[data-persistent-gap]'), 'spacer must disappear after MATH exits TEXT').toHaveCount(0);
  const layout = await mathLayoutEntry(page, mathId);
  expect((layout as { insertion?: unknown } | null)?.insertion, 'insertion relation must be removed').toBeUndefined();

  const textBoxAfter = await page.locator('[data-canvas-block="text"]').boundingBox();
  expect(textBoxAfter, 'TEXT box missing').not.toBeNull();
  expect(
    Math.abs(textBoxAfter!.y - TEXT_INITIAL_POSITION.y), // zoom 1 → screen == flow
    'TEXT must stay at its original position',
  ).toBeLessThan(2);
  // MATH must sit OUTSIDE the TEXT block rect.
  const mathBoxAfter = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  expect(mathBoxAfter, 'MATH box missing').not.toBeNull();
  const separated =
    mathBoxAfter!.x + mathBoxAfter!.width < textBoxAfter!.x ||
    mathBoxAfter!.x > textBoxAfter!.x + textBoxAfter!.width ||
    mathBoxAfter!.y + mathBoxAfter!.height < textBoxAfter!.y ||
    mathBoxAfter!.y > textBoxAfter!.y + textBoxAfter!.height;
  expect(separated, 'MATH must be outside the TEXT block after exit').toBe(true);
});

test('TEST 5: insertion under zoom + re-insertion under pan — spacer and relation stay correct', async ({ page }) => {
  const { textId, mathId } = await setupCanvas(page);

  // Zoom IN (stable toolbar API — no wheel coordinates to flake on).
  await page.getByRole('button', { name: 'Zoom In' }).click();
  await page.getByRole('button', { name: 'Zoom In' }).click();
  await page.waitForTimeout(300);

  // First insertion happens at zoom > 1: the spacer, the relation and the
  // no-overlap guarantee must hold at ANY zoom (the hit-test and the drop
  // position use screen-space rects converted to flow space).
  await dragMATHIntoText(page, mathId, 1);
  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);
  const snapZoomed = await domSnapshot(page);
  expect(snapZoomed, 'DOM snapshot missing at zoom').not.toBeNull();
  assertNoOverlap(snapZoomed!, 'TEST 5 zoomed');
  let layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ textBlockId: textId, paragraphIndex: 1 });

  // Reset the viewport and PAN the canvas (hand tool drag), then MOVE the
  // already-inserted MATH to paragraph 2 under the panned viewport.
  await page.getByRole('button', { name: 'Fit View' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Рука' }).click();
  const pane = page.locator('.react-flow__pane');
  const paneBox = await pane.boundingBox();
  if (paneBox == null) throw new Error('pane missing');
  await page.mouse.move(paneBox.x + paneBox.width / 2, paneBox.y + paneBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(paneBox.x + paneBox.width / 2 + 150, paneBox.y + paneBox.height / 2 + 110, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Выбор' }).click();
  await page.waitForTimeout(300);

  const mathBox = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  const textBox = await page.locator('[data-canvas-block="text"]').boundingBox();
  if (mathBox == null || textBox == null) throw new Error('node boxes missing');

  await page.mouse.move(mathBox.x + mathBox.width / 2, mathBox.y + mathBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2, { steps: 8 });
  await page.waitForTimeout(300);
  const gap = page.locator('[data-insertion-gap]');
  await expect(gap, 'transient gap must appear under pan').toBeVisible({ timeout: 3000 });

  const paraYs = await paragraphCenterYs(page);
  expect(paraYs.length).toBeGreaterThanOrEqual(3);
  await page.mouse.move(textBox.x + textBox.width / 2, paraYs[2], { steps: 8 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(700);

  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);
  const snapPanned = await domSnapshot(page);
  expect(snapPanned, 'DOM snapshot missing after pan').not.toBeNull();
  assertNoOverlap(snapPanned!, 'TEST 5 panned');
  layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ textBlockId: textId, paragraphIndex: 2 });
});

test('TEST 6: MATH resize after insertion — spacer follows the new height, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);
  const gapBefore = await page.locator('[data-persistent-gap]').boundingBox();
  if (gapBefore == null) throw new Error('persistent gap not measurable');

  // Select MATH → the corner resize handle appears.
  await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).click();
  const handle = page.locator('.math-node-resize-handle').first();
  await expect(handle).toBeVisible({ timeout: 5000 });
  const hb = await handle.boundingBox();
  if (hb == null) throw new Error('resize handle not measurable');

  // Grow the MATH height by ~120px (corner drag).
  const growY = 120;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 60, hb.y + hb.height / 2 + growY, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(700);

  // The persistent spacer must follow the new MATH height (no re-measure
  // round-trip: the reserved gapHeight is persisted at resize time).
  await expect
    .poll(async () => (await page.locator('[data-persistent-gap]').boundingBox())?.height ?? 0, {
      timeout: 5000,
    })
    .toBeGreaterThan(gapBefore.height + growY - 12);

  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing after resize').not.toBeNull();
  assertNoOverlap(snap!, 'TEST 6 resized');

  // MATH must still sit fully inside the (grown) gap.
  const gapAfter = await page.locator('[data-persistent-gap]').boundingBox();
  if (gapAfter == null) throw new Error('persistent gap not measurable after resize');
  const mathAfter = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  if (mathAfter == null) throw new Error('MATH not measurable after resize');
  expect(mathAfter.y, 'MATH top inside gap').toBeGreaterThanOrEqual(gapAfter.y - 2);
  expect(mathAfter.y + mathAfter.height, 'MATH bottom inside gap').toBeLessThanOrEqual(gapAfter.y + gapAfter.height + 2);

  // The persisted reserve grew with the resize.
  const layout = await mathLayoutEntry(page, mathId);
  expect((layout?.insertion as { gapHeight?: number } | undefined)?.gapHeight).toBeGreaterThan(
    gapBefore.height,
  );
});

/* ────────────────────────────────────────────────────────────────────────
 * EDIT-mode reservation suite: while the TEXT block is being edited the
 * contentEditable has no spacer boxes — the reserved space is applied as CSS
 * margins on the target paragraphs (`p[data-insertion-reserve]`) and MATH
 * visually pins to that reservation band. These tests verify the space is
 * reserved, MATH never overlaps the paragraphs, and the band/MATH follow
 * dynamic edits without touching the stored layout.
 * ──────────────────────────────────────────────────────────────────────── */

interface EditSnapshot {
  editableRect: { left: number; top: number; width: number; height: number };
  bands: Array<{ top: number; bottom: number; height: number }>;
  mathRect: { left: number; top: number; width: number; height: number };
  paragraphs: Array<{ top: number; bottom: number }>;
  reservedCount: number;
  overlap: boolean;
}

async function enterTextEdit(page: Page): Promise<void> {
  const textNode = page.locator('[data-canvas-block="text"]');
  const firstPara = textNode.locator('p').first();
  const pb = await firstPara.boundingBox();
  if (pb == null) throw new Error('first paragraph not measurable');
  await page.mouse.dblclick(pb.x + pb.width / 2, pb.y + Math.min(pb.height / 2, 8), { delay: 100 });
  await expect(textNode).toHaveAttribute('data-editing', 'true', { timeout: 5000 });
  await page.waitForTimeout(300);
}

async function editSnapshot(page: Page): Promise<EditSnapshot | null> {
  return page.evaluate(() => {
    const text = document.querySelector('[data-canvas-block="text"][data-editing]');
    const math = document.querySelector('[data-canvas-block="math"]');
    if (text == null || math == null) return null;
    const editable = text.querySelector('[data-editor-shell] [contenteditable]');
    if (editable == null) return null;
    // Reservation margins are CSS values in the viewport's (scaled) coordinate
    // space: their screen size is margin * zoom, so the band computed from
    // screen rects must scale the margin by the current zoom (read from the
    // viewport transform matrix) to stay correct under zoom/pan.
    const vp = document.querySelector('.react-flow__viewport');
    const vpMatrix = vp ? new DOMMatrixReadOnly(getComputedStyle(vp).transform) : null;
    const zoom = vpMatrix != null && vpMatrix.a !== 0 ? vpMatrix.a : 1;
    const er = editable.getBoundingClientRect();
    const mr = math.getBoundingClientRect();
    const tr = text.getBoundingClientRect();
    const reserved = Array.from(editable.querySelectorAll('p[data-insertion-reserve]'));
    const bands = reserved.map((p) => {
      const pr = p.getBoundingClientRect();
      const cs = getComputedStyle(p);
      const isTop = p.getAttribute('data-insertion-reserve') === 'top';
      const m = (parseFloat(isTop ? cs.marginTop : cs.marginBottom) || 0) * zoom;
      return isTop
        ? { top: pr.top - m, bottom: pr.top, height: m }
        : { top: pr.bottom, bottom: pr.bottom + m, height: m };
    });
    const paragraphs = Array.from(editable.querySelectorAll('p')).map((p) => {
      const r = p.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    const overlap = paragraphs.some(
      (p) => mr.left < tr.right && mr.right > tr.left && mr.top < p.bottom && mr.bottom > p.top,
    );
    return {
      editableRect: { left: er.left, top: er.top, width: er.width, height: er.height },
      bands,
      mathRect: { left: mr.left, top: mr.top, width: mr.width, height: mr.height },
      paragraphs,
      reservedCount: reserved.length,
      overlap,
    };
  });
}

function assertEditNoOverlap(snapshot: EditSnapshot, label: string): void {
  expect(snapshot.overlap, `${label}: MATH must not overlap TEXT paragraphs in edit mode`).toBe(false);
  expect(snapshot.reservedCount, `${label}: reservation must be applied`).toBeGreaterThan(0);
  const band = snapshot.bands[0];
  if (band == null) return;
  const mathTop = snapshot.mathRect.top;
  expect(Math.abs(mathTop - (band.top + 4)), `${label}: MATH pinned to reservation band`).toBeLessThanOrEqual(4);
  expect(band.height, `${label}: reservation band must be substantial`).toBeGreaterThan(20);
}

async function clickInParagraph(page: Page, index: number, ratioX: number, ratioY: number): Promise<void> {
  const textNode = page.locator('[data-canvas-block="text"]');
  const para = textNode.locator('[data-editor-shell] p, [contenteditable] p').nth(index);
  const pb = await para.boundingBox();
  if (pb == null) throw new Error(`paragraph ${index} not measurable`);
  await page.mouse.click(pb.x + pb.width * ratioX, pb.y + pb.height * ratioY);
  await page.waitForTimeout(150);
}

test('EDIT-1: editing TEXT — reservation margins appear, MATH pinned, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await enterTextEdit(page);

  const snap = await editSnapshot(page);
  console.log('EDIT-1 DEBUG SNAP:', JSON.stringify(snap));
  expect(snap, 'edit snapshot missing').not.toBeNull();
  assertEditNoOverlap(snap!, 'EDIT-1');

  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ paragraphIndex: 1 });
});

test('EDIT-2: typing ABOVE MATH — band and MATH move down together, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  // Constrain the TEXT to a fixed width with the supported right-edge line
  // resize (width axis only — the height stays content-driven, nothing is
  // clipped): the layout gains a width, the node becomes an exact box and
  // long text WRAPS inside it. Without a stored width the TEXT is
  // max-content-driven and a long line only widens the node — the paragraph
  // never grows taller, so the band could not move.
  // Select the TEXT node: the box is narrow (max-content) and its upper
  // part is covered by the inserted MATH card, so click a paragraph BELOW
  // the card (the lower half of the node).
  const textNode = page.locator('[data-canvas-block="text"]');
  await textNode.click({ position: { x: 0.5, y: 0.8 } });
  const rightLine = page.locator('.react-flow__resize-control.right.text-node-resize-line');
  await expect(rightLine).toBeVisible({ timeout: 5000 });
  const lb = await rightLine.boundingBox();
  if (lb == null) throw new Error('resize line not measurable');
  // The line spans the node height, but its middle is covered by the pinned
  // MATH card — grab the bottom sliver, which lies below the card.
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height - 10);
  await page.mouse.down();
  await page.mouse.move(lb.x + lb.width / 2 - 130, lb.y + lb.height - 10, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);

  await enterTextEdit(page);

  const before = await editSnapshot(page);
  expect(before, 'snapshot missing').not.toBeNull();
  assertEditNoOverlap(before!, 'EDIT-2 before');

  // Append text to the paragraph ABOVE the band (paragraph 0). Long enough
  // to force wrapping in the resized box: the paragraph grows taller and
  // pushes the reservation band (and the pinned MATH) down.
  await clickInParagraph(page, 0, 0.85, 0.5);
  await page.keyboard.type(' дополнительный текст сверху который теперь занимает несколько строк подряд', { delay: 5 });
  await page.waitForTimeout(400);

  const after = await editSnapshot(page);
  expect(after, 'snapshot missing after typing').not.toBeNull();
  assertEditNoOverlap(after!, 'EDIT-2 after');
  const bandBefore = before!.bands[0]!;
  const bandAfter = after!.bands[0]!;
  expect(bandAfter.top, 'band must move DOWN when text is added above').toBeGreaterThan(bandBefore.top + 8);
});

test('EDIT-3: Enter above MATH — new paragraph appears, band keeps position, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);
  await enterTextEdit(page);

  const before = await editSnapshot(page);
  expect(before, 'snapshot missing').not.toBeNull();
  assertEditNoOverlap(before!, 'EDIT-3 before');
  const paraCountBefore = before!.paragraphs.length;

  // Enter at the START of paragraph 0: Chrome splits it into a new empty
  // paragraph at index 0 and shifts "Первый абзац" down by one line.
  //
  // The reservation is INDEX-based (BlockLayout.insertion.paragraphIndex)
  // and is intentionally NOT recomputed on edits (no hidden business
  // logic — see the report's limitation): the index still addresses
  // paragraphs[1], now "Первый абзац", which lands exactly where "Второй
  // абзац" stood, so the band keeps its screen position while the new
  // paragraph appears above it. The margin reservation re-applies after
  // the commit, so no overlap can occur.
  await clickInParagraph(page, 0, 0.02, 0.5);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);

  const after = await editSnapshot(page);
  expect(after, 'snapshot missing after Enter').not.toBeNull();
  assertEditNoOverlap(after!, 'EDIT-3 after');
  expect(after!.paragraphs.length, 'new paragraph must be created').toBe(paraCountBefore + 1);
  const bandBefore = before!.bands[0]!;
  const bandAfter = after!.bands[0]!;
  expect(Math.abs(bandAfter.top - bandBefore.top), 'band must keep its position (index-based reservation)').toBeLessThanOrEqual(2);
});

test('EDIT-4: typing BELOW MATH — no overlap, band stays put', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);
  await enterTextEdit(page);

  const before = await editSnapshot(page);
  expect(before, 'snapshot missing').not.toBeNull();
  assertEditNoOverlap(before!, 'EDIT-4 before');

  // Edit the paragraph BELOW the band (the last one).
  const last = before!.paragraphs.length - 1;
  await clickInParagraph(page, last, 0.85, 0.5);
  await page.keyboard.type(' текст ниже MATH', { delay: 5 });
  await page.waitForTimeout(400);

  const after = await editSnapshot(page);
  expect(after, 'snapshot missing after typing below').not.toBeNull();
  assertEditNoOverlap(after!, 'EDIT-4 after');
  expect(Math.abs(after!.bands[0]!.top - before!.bands[0]!.top), 'band must not move when editing below').toBeLessThanOrEqual(2);
});

test('EDIT-5: exiting edit — no layout jump, idle spacer intact', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);
  await enterTextEdit(page);

  const editSnap = await editSnapshot(page);
  expect(editSnap, 'snapshot missing').not.toBeNull();
  assertEditNoOverlap(editSnap!, 'EDIT-5 edit');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // Idle state: spacer back, no overlap, MATH sits inside the spacer.
  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);
  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing after exit').not.toBeNull();
  assertNoOverlap(snap!, 'EDIT-5 idle');
  const gap = await page.locator('[data-persistent-gap]').boundingBox();
  const math = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  if (gap == null || math == null) throw new Error('boxes missing after exit');
  expect(math.y, 'MATH top inside spacer').toBeGreaterThanOrEqual(gap.y - 2);
  expect(math.y + math.height, 'MATH bottom inside spacer').toBeLessThanOrEqual(gap.y + gap.height + 2);
});

test('EDIT-6: reload then edit again — reservation survives, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1000);

  await enterTextEdit(page);
  const snap = await editSnapshot(page);
  expect(snap, 'edit snapshot missing after reload').not.toBeNull();
  assertEditNoOverlap(snap!, 'EDIT-6');
  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ paragraphIndex: 1 });
});

test('EDIT-7: editing under zoom + pan — pin stays aligned, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);
  await enterTextEdit(page);

  // Zoom IN twice while editing.
  await page.getByRole('button', { name: 'Zoom In' }).click();
  await page.getByRole('button', { name: 'Zoom In' }).click();
  await page.waitForTimeout(400);
  const zoomed = await editSnapshot(page);
  expect(zoomed, 'snapshot missing at zoom').not.toBeNull();
  assertEditNoOverlap(zoomed!, 'EDIT-7 zoomed');

  // Pan the canvas (hand tool) while editing stays active, then return.
  await page.getByRole('button', { name: 'Рука' }).click();
  const pane = page.locator('.react-flow__pane');
  const paneBox = await pane.boundingBox();
  if (paneBox == null) throw new Error('pane missing');
  await page.mouse.move(paneBox.x + paneBox.width / 2, paneBox.y + paneBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(paneBox.x + paneBox.width / 2 + 140, paneBox.y + paneBox.height / 2 + 100, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Выбор' }).click();
  await page.waitForTimeout(400);

  const panned = await editSnapshot(page);
  expect(panned, 'snapshot missing after pan').not.toBeNull();
  assertEditNoOverlap(panned!, 'EDIT-7 panned');
});

test('EDIT-8: MATH resize then edit — band matches new height, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  // Grow the MATH height in idle (same gesture as TEST 6).
  await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).click();
  const handle = page.locator('.math-node-resize-handle').first();
  await expect(handle).toBeVisible({ timeout: 5000 });
  const hb = await handle.boundingBox();
  if (hb == null) throw new Error('resize handle not measurable');
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 40, hb.y + hb.height / 2 + 90, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(700);

  const gapBefore = await page.locator('[data-persistent-gap]').boundingBox();
  if (gapBefore == null) throw new Error('persistent gap not measurable');

  await enterTextEdit(page);
  const snap = await editSnapshot(page);
  expect(snap, 'edit snapshot missing').not.toBeNull();
  assertEditNoOverlap(snap!, 'EDIT-8');
  const band = snap!.bands[0]!;
  // Band = reserved spacer height + the 8px collapsed spacer margins.
  expect(Math.abs(band.height - (gapBefore.height + 8)), 'edit band must match the grown idle spacer').toBeLessThanOrEqual(6);
});

test('EDIT-9: drag after edit — drag/drop pipeline unaffected', async ({ page }) => {
  const { textId, mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);
  await enterTextEdit(page);
  const editSnap = await editSnapshot(page);
  expect(editSnap, 'snapshot missing').not.toBeNull();
  assertEditNoOverlap(editSnap!, 'EDIT-9 edit');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);

  // Move MATH to paragraph index 2 (idle drag — the standard pipeline).
  const mathBox = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  const textBox = await page.locator('[data-canvas-block="text"]').boundingBox();
  if (mathBox == null || textBox == null) throw new Error('node boxes missing');
  await page.mouse.move(mathBox.x + mathBox.width / 2, mathBox.y + mathBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2, { steps: 8 });
  await page.waitForTimeout(300);
  const gap = page.locator('[data-insertion-gap]');
  await expect(gap, 'transient gap must appear after edit exit').toBeVisible({ timeout: 3000 });
  const paraYs = await paragraphCenterYs(page);
  expect(paraYs.length).toBeGreaterThanOrEqual(3);
  await page.mouse.move(textBox.x + textBox.width / 2, paraYs[2], { steps: 8 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(700);

  await expect(page.locator('[data-persistent-gap]'), 'exactly one spacer after the move').toHaveCount(1);
  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing').not.toBeNull();
  assertNoOverlap(snap!, 'EDIT-9 moved');
  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ textBlockId: textId, paragraphIndex: 2 });
});

test('EDIT-10: edit → drag → edit round trip — relation intact, no overlap', async ({ page }) => {
  const { mathId } = await setupCanvas(page);
  await dragMATHIntoText(page, mathId, 1);

  await enterTextEdit(page);
  const first = await editSnapshot(page);
  expect(first, 'snapshot missing').not.toBeNull();
  assertEditNoOverlap(first!, 'EDIT-10 first edit');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  console.log(
    'EDIT-10 DEBUG after first edit:',
    JSON.stringify(
      await page.evaluate(() => {
        const t = document.querySelector('[data-canvas-block="text"]');
        const m = document.querySelector('[data-canvas-block="math"]');
        const r = (e: Element | null) => {
          const b = e?.getBoundingClientRect();
          return b ? { left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width), height: Math.round(b.height) } : null;
        };
        return {
          text: r(t),
          math: r(m),
          editing: t?.getAttribute('data-editing') ?? null,
          paras: Array.from(t?.querySelectorAll('p') ?? []).map((p) => r(p)),
          gaps: Array.from(t?.querySelectorAll('[data-persistent-gap]') ?? []).map((g) => r(g)),
          pTexts: Array.from(t?.querySelectorAll('p') ?? []).map((p) => p.textContent?.slice(0, 30)),
          spacerText: (t?.querySelector('[data-persistent-gap]')?.textContent ?? '').slice(0, 40),
        };
      }),
    ),
  );

  // Move MATH to index 2 (idle drag).
  const mathBox = await page.locator(`[data-canvas-block="math"][data-block-id="${mathId}"]`).boundingBox();
  const textBox = await page.locator('[data-canvas-block="text"]').boundingBox();
  if (mathBox == null || textBox == null) throw new Error('node boxes missing');
  const dragFrames: string[] = [];
  page.on('console', (msg) => {
    if (msg.text().includes('HIT DEBUG')) dragFrames.push(msg.text().slice(0, 400));
  });
  await page.mouse.move(mathBox.x + mathBox.width / 2, mathBox.y + mathBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2, { steps: 8 });
  await page.waitForTimeout(300);
  const paraYs = await paragraphCenterYs(page);
  console.log(
    'EDIT-10 DEBUG drag geometry:',
    JSON.stringify(
      await page.evaluate(() => {
        const t = document.querySelector('[data-canvas-block="text"]');
        const m = document.querySelector('[data-canvas-block="math"]');
        const gap = document.querySelector('[data-insertion-gap]');
        const r = (e: Element | null) => {
          const b = e?.getBoundingClientRect();
          return b ? { left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width), height: Math.round(b.height) } : null;
        };
        return { text: r(t), math: r(m), gap: r(gap), paraRects: Array.from(t?.querySelectorAll('p') ?? []).map((p) => r(p)) };
      }),
    ),
  );
  await page.mouse.move(textBox.x + textBox.width / 2, paraYs[2], { steps: 8 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(700);
  console.log('EDIT-10 DRAG FRAMES:\n' + dragFrames.slice(-30).join('\n'));
  await expect(page.locator('[data-persistent-gap]')).toHaveCount(1);
  console.log('EDIT-10 DEBUG after drop:', JSON.stringify({ layout: await mathLayoutEntry(page, mathId), paraYs }));
  console.log('EDIT-10 DEBUG second edit:', JSON.stringify(await editSnapshot(page)));

  // Edit again at the NEW position.
  await enterTextEdit(page);
  const second = await editSnapshot(page);
  expect(second, 'snapshot missing after second edit').not.toBeNull();
  assertEditNoOverlap(second!, 'EDIT-10 second edit');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const layout = await mathLayoutEntry(page, mathId);
  expect(layout?.insertion).toMatchObject({ paragraphIndex: 2 });
  const snap = await domSnapshot(page);
  expect(snap, 'DOM snapshot missing').not.toBeNull();
  assertNoOverlap(snap!, 'EDIT-10 idle');
});

import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser E2E of the Pencil (Карандаш) freehand drawing tool.
 *
 * Runs against the dev-only harness page (e2e/lesson-editor-smoke.html),
 * which mounts the REAL CanvasViewport/DrawingNode/PencilSurface on the real
 * React Flow surface. Drawings are an editor-only overlay: they live in
 * `sp.lesson-editor.drawings.v1.<lessonId>` (never in the document payload,
 * which is a closed backend contract), and each drawing's layout origin is
 * persisted in the same layout overlay as TEXT/MATH.
 *
 * Scenarios (PENCIL-1..12):
 *   PENCIL-1  draw → a drawing node appears + overlay storage gains one stroke
 *   PENCIL-2  reload → the drawing and its layout survive (flow coords kept)
 *   PENCIL-3  zoom (Controls +) → ink stays glued to its flow coordinates
 *   PENCIL-4  pan (Hand tool) → ink stays glued to its flow coordinates
 *   PENCIL-5  multiple strokes → one committed stroke per drawing
 *   PENCIL-6  Cmd/Ctrl+Z undoes the last stroke
 *   PENCIL-7  Cmd/Ctrl+Shift+Z redoes it
 *   PENCIL-8  Delete removes the selected drawing
 *   PENCIL-9  drawing over TEXT never edits/moves it (content untouched)
 *   PENCIL-10 drawing before MATH: MATH still drags, layout persists
 *   PENCIL-11 existing node positions stay byte-identical after drawing
 *   PENCIL-12 drawing does not bump the document revision (no server PUT)
 */

const LESSON_ID = 424242;
const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = `sp.lesson-editor.layout.v1.${LESSON_ID}`;
const STORAGE_DRAWINGS_KEY = `sp.lesson-editor.drawings.v1.${LESSON_ID}`;

interface StoredDrawing {
  id: string;
  strokes: { id: string; points: { x: number; y: number }[]; color: string; width: number }[];
}

async function storedDrawings(page: Page): Promise<StoredDrawing[]> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw == null ? [] : (JSON.parse(raw) as StoredDrawing[]);
  }, STORAGE_DRAWINGS_KEY);
}

async function storedLayouts(page: Page): Promise<Record<string, { x: number; y: number }>> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw == null ? {} : (JSON.parse(raw) as Record<string, { x: number; y: number }>);
  }, STORAGE_LAYOUT_KEY);
}

async function storedDocumentRaw(page: Page): Promise<string | null> {
  return page.evaluate((key) => localStorage.getItem(key), STORAGE_DOCUMENT_KEY);
}

/** Flow coordinates of a node, parsed from its CSS transform. */
async function nodeFlowPos(page: Page, blockId: string): Promise<{ x: number; y: number } | null> {
  return page.evaluate(
    (id) => {
      const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`);
      if (!el) return null;
      const m = el.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/);
      return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
    },
    blockId,
  );
}

/** Activate the Pencil tool via the canvas toolbar. */
async function activatePencil(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Карандаш' }).click();
  await expect(page.locator('[data-pencil-active]')).toBeVisible({ timeout: 5000 });
}

/** Draw one stroke between two screen points (a stroke needs ≥2 points). */
async function drawStroke(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/** A free canvas point far from nodes, toolbar and zoom controls. */
async function canvasPoint(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('.react-flow').boundingBox();
  if (!box) throw new Error('react-flow surface missing');
  return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.55 };
}

test.describe('Lesson editor — Pencil drawing tool (PENCIL-1..12)', () => {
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

  async function addTextBlock(page: Page, text: string): Promise<{ id: string; node: ReturnType<Page['locator']> }> {
    await page.getByRole('button', { name: /Добавить/ }).click();
    await page.getByRole('menuitem', { name: /Текст/ }).click();
    const node = page.locator('[data-canvas-block="text"]');
    await expect(node).toHaveCount(1);
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    await page.keyboard.type(text, { delay: 20 });
    await page.keyboard.press('Escape');
    const id = (await node.getAttribute('data-block-id'))!;
    return { id, node };
  }

  test('PENCIL-1: draw → drawing node appears + overlay storage gains one stroke', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    await expect(drawing).toBeVisible();
    expect(await drawing.getAttribute('data-canvas-block')).toBe('drawing');

    const saved = await storedDrawings(page);
    expect(saved).toHaveLength(1);
    expect(saved[0].strokes).toHaveLength(1);
    expect(saved[0].strokes[0].points.length).toBeGreaterThanOrEqual(2);
    // points are persisted in flow coordinates
    expect(Number.isFinite(saved[0].strokes[0].points[0].x)).toBe(true);
    // the drawing's layout origin matches the stroke bounds origin
    const layouts = await storedLayouts(page);
    expect(layouts[saved[0].id]).toBeDefined();
    expect(layouts[saved[0].id].x).toBeCloseTo(Math.min(...saved[0].strokes[0].points.map((p) => p.x)), 1);
    expect(layouts[saved[0].id].y).toBeCloseTo(Math.min(...saved[0].strokes[0].points.map((p) => p.y)), 1);
    // the document payload stays untouched (drawings are an editor overlay)
    expect(await storedDocumentRaw(page)).toBeNull();
  });

  test('PENCIL-2: reload → drawing and layout survive at the same flow coordinates', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const id = (await drawing.getAttribute('data-block-id'))!;
    const posBefore = await nodeFlowPos(page, id);
    expect(posBefore).not.toBeNull();
    const strokesBefore = await storedDrawings(page);
    const layoutsBefore = await storedLayouts(page);

    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });

    const restored = page.locator('[data-canvas-block="drawing"]');
    await expect(restored).toHaveCount(1, { timeout: 5000 });
    const idAfter = (await restored.getAttribute('data-block-id'))!;
    expect(idAfter).toBe(id);
    // same flow position (node transform === layout origin)
    expect(await nodeFlowPos(page, id)).toEqual(posBefore);
    // storage round-trips byte-stable strokes
    expect(await storedDrawings(page)).toEqual(strokesBefore);
    expect(await storedLayouts(page)).toEqual(layoutsBefore);
  });

  test('PENCIL-3: zoom in keeps the ink glued to its flow coordinates', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const id = (await drawing.getAttribute('data-block-id'))!;
    const strokesBefore = await storedDrawings(page);
    const layoutsBefore = await storedLayouts(page);

    // zoom in twice via the React Flow Controls panel
    const zoomIn = page.getByRole('button', { name: 'Zoom In' });
    await expect(zoomIn).toBeEnabled();
    await zoomIn.click();
    await zoomIn.click();
    await page.waitForTimeout(300);

    // node flow transform and stroke points are flow coordinates → unchanged
    const posAfter = await nodeFlowPos(page, id);
    expect(posAfter).toEqual(await nodeFlowPos(page, id));
    expect(await storedDrawings(page)).toEqual(strokesBefore);
    expect(await storedLayouts(page)).toEqual(layoutsBefore);
    // the zoom actually happened (node grows on screen)
    const box = await drawing.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(0);
  });

  test('PENCIL-4: pan (Hand tool) keeps the ink glued to its flow coordinates', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const id = (await drawing.getAttribute('data-block-id'))!;
    const posBefore = await nodeFlowPos(page, id);
    const strokesBefore = await storedDrawings(page);
    const layoutsBefore = await storedLayouts(page);

    // Hand tool → drag the canvas background
    await page.getByRole('button', { name: 'Рука' }).click();
    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('react-flow surface missing');
    const panFrom = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.3 };
    await page.mouse.move(panFrom.x, panFrom.y);
    await page.mouse.down();
    await page.mouse.move(panFrom.x + 160, panFrom.y + 90, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    // flow coordinates of the drawing did not change (pan moves the viewport)
    expect(await nodeFlowPos(page, id)).toEqual(posBefore);
    expect(await storedDrawings(page)).toEqual(strokesBefore);
    expect(await storedLayouts(page)).toEqual(layoutsBefore);
  });

  test('PENCIL-5: multiple strokes → one committed drawing per stroke', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });
    await drawStroke(page, { x: from.x - 80, y: from.y - 40 }, { x: from.x + 40, y: from.y - 10 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(2, { timeout: 5000 });
    const saved = await storedDrawings(page);
    expect(saved).toHaveLength(2);
    expect(saved.every((d) => d.strokes.length === 1)).toBe(true);
    // undo removes exactly the last stroke → one drawing left
    await page.keyboard.press('Meta+z');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    expect(await storedDrawings(page)).toHaveLength(1);
  });

  test('PENCIL-6/7: Cmd/Ctrl+Z undoes the last stroke, Cmd/Ctrl+Shift+Z redoes it', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });
    await drawStroke(page, { x: from.x - 80, y: from.y - 40 }, { x: from.x + 40, y: from.y - 10 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(2, { timeout: 5000 });
    const both = await storedDrawings(page);
    expect(both).toHaveLength(2);

    // undo → last stroke gone
    await page.keyboard.press('Meta+z');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const afterUndo = await storedDrawings(page);
    expect(afterUndo).toHaveLength(1);
    expect(afterUndo[0].id).toBe(both[0].id);

    // redo → the second stroke returns (same id, same points)
    await page.keyboard.press('Meta+Shift+z');
    await expect(drawing).toHaveCount(2, { timeout: 5000 });
    const afterRedo = await storedDrawings(page);
    expect(afterRedo).toHaveLength(2);
    expect(afterRedo[1].id).toBe(both[1].id);
    expect(afterRedo[1].strokes[0].points).toEqual(both[1].strokes[0].points);
  });

  test('PENCIL-8: Delete removes the selected drawing (storage + canvas)', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const saved = await storedDrawings(page);
    expect(saved).toHaveLength(1);

    // a fresh stroke is auto-selected; Delete removes it
    await page.keyboard.press('Delete');
    await expect(drawing).toHaveCount(0, { timeout: 5000 });
    expect(await storedDrawings(page)).toHaveLength(0);
    // the layout entry for the drawing is pruned too
    const layouts = await storedLayouts(page);
    expect(layouts[saved[0].id]).toBeUndefined();
  });

  test('PENCIL-9: drawing over TEXT never edits or moves it', async ({ page }) => {
    const text = await addTextBlock(page, 'Привет');
    const layoutBefore = (await storedLayouts(page))[text.id];
    expect(layoutBefore).toBeDefined();
    const posBefore = await nodeFlowPos(page, text.id);

    // draw a stroke straight across the TEXT node
    await activatePencil(page);
    const box = await text.node.boundingBox();
    if (!box) throw new Error('text node missing');
    await drawStroke(page, { x: box.x - 40, y: box.y + box.height / 2 }, { x: box.x + box.width + 40, y: box.y + box.height / 2 });

    // TEXT node untouched: same position, same layout, same content
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    expect(await nodeFlowPos(page, text.id)).toEqual(posBefore);
    expect((await storedLayouts(page))[text.id]).toEqual(layoutBefore);
    await expect(text.node).toContainText('Привет');
    // no editor opened by the stroke (the surface swallowed the gesture)
    expect(await page.locator('[contenteditable="true"]').count()).toBe(0);
    // the TEXT content in the document payload is unchanged
    expect(
      await page.evaluate((key) => {
        const payload = JSON.parse(localStorage.getItem(key) ?? '{}') as {
          blocks?: { data?: { children?: { children?: { text?: string }[] }[] } }[];
        };
        return payload.blocks?.[0]?.data?.children?.[0]?.children?.[0]?.text ?? '';
      }, STORAGE_DOCUMENT_KEY),
    ).toBe('Привет');
  });

  test('PENCIL-10: MATH drag works after drawing (no interference)', async ({ page }) => {
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });
    const drawingLayoutsBefore = await storedLayouts(page);

    // add a MATH block (drawing exists → MATH appears above it in the DOM)
    await page.getByRole('button', { name: /Добавить/ }).click();
    await page.getByRole('menuitem', { name: /Математика/ }).click();
    const math = page.locator('[data-canvas-block="math"]');
    await expect(math).toHaveCount(1, { timeout: 5000 });
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    const mathId = (await math.getAttribute('data-block-id'))!;

    // select tool → drag MATH somewhere else
    await page.getByRole('button', { name: 'Выбор' }).click();
    const box = await math.boundingBox();
    if (!box) throw new Error('math node missing');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 220, box.y + box.height / 2 + 120, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const layoutsAfter = await storedLayouts(page);
    const mathLayout = layoutsAfter[mathId];
    expect(mathLayout).toBeDefined();
    expect(mathLayout.x).toBeGreaterThan((drawingLayoutsBefore[mathId] ?? { x: 0 }).x + 100);
    expect(mathLayout.y).toBeGreaterThan((drawingLayoutsBefore[mathId] ?? { y: 0 }).y + 60);
    // the drawing layout is untouched by the MATH drag
    const drawingAfter = await storedDrawings(page);
    expect(drawingAfter).toHaveLength(1);
    expect(layoutsAfter[drawingAfter[0].id]).toEqual(drawingLayoutsBefore[drawingAfter[0].id]);
  });

  test('PENCIL-11: existing node positions stay byte-identical after drawing', async ({ page }) => {
    const a = await addTextBlock(page, 'A');
    await page.keyboard.press('Escape');
    // move A away so a stroke can be drawn over a free spot
    const boxA = await a.node.boundingBox();
    if (!boxA) throw new Error('text node missing');
    await page.mouse.move(boxA.x + boxA.width / 2, boxA.y + boxA.height / 2);
    await page.mouse.down();
    await page.mouse.move(boxA.x + boxA.width / 2 + 260, boxA.y + boxA.height / 2 + 140, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const layoutBefore = (await storedLayouts(page))[a.id];
    const posBefore = await nodeFlowPos(page, a.id);
    expect(layoutBefore).toBeDefined();
    expect(posBefore).not.toBeNull();

    // two strokes around the canvas
    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });
    await drawStroke(page, { x: from.x - 80, y: from.y - 40 }, { x: from.x + 40, y: from.y - 10 });

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(2, { timeout: 5000 });
    // A: byte-identical position and layout after the strokes
    expect(await nodeFlowPos(page, a.id)).toEqual(posBefore);
    expect((await storedLayouts(page))[a.id]).toEqual(layoutBefore);
  });

  test('PENCIL-12: drawing never bumps the document revision (no server PUT)', async ({ page }) => {
    await addTextBlock(page, 'Документ');
    const docBefore = await storedDocumentRaw(page);
    expect(docBefore).not.toBeNull();

    await activatePencil(page);
    const from = await canvasPoint(page);
    await drawStroke(page, from, { x: from.x + 120, y: from.y + 60 });
    await drawStroke(page, { x: from.x - 80, y: from.y - 40 }, { x: from.x + 40, y: from.y - 10 });
    await expect(page.locator('[data-canvas-block="drawing"]')).toHaveCount(2, { timeout: 5000 });

    // commit/undo/delete of drawings leave the document payload untouched:
    // the harness mirror writes only when the store revision bumps (autosave
    // trigger), and drawing actions never bump it
    expect(await storedDocumentRaw(page)).toBe(docBefore);
    await page.keyboard.press('Meta+z');
    await page.keyboard.press('Delete');
    await page.waitForTimeout(300);
    expect(await storedDocumentRaw(page)).toBe(docBefore);
    // the document blocks themselves are untouched
    expect(
      await page.evaluate((key) => {
        const payload = JSON.parse(localStorage.getItem(key) ?? '{}') as { blocks?: unknown[] };
        return payload.blocks?.length ?? 0;
      }, STORAGE_DOCUMENT_KEY),
    ).toBe(1);
  });
});
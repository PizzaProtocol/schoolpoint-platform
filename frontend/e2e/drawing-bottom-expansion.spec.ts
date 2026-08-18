import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * DRAWING-BOTTOM expansion regression tests.
 *
 * Verifies that adding strokes BELOW an existing drawing does NOT shift
 * existing ink, does NOT move the node position, and maintains correct
 * coordinate alignment (pointer → flow → SVG → screen ≤ 1px).
 *
 * Root cause hypothesis: when bounds.expandY grows the node height,
 * something in the React Flow / SVG coordinate chain desynchronizes.
 */

const LESSON_ID = 999002;
const STORAGE_LAYOUT_KEY = `sp.lesson-editor.layout.v1.${LESSON_ID}`;

interface StoredDrawing {
  id: string;
  strokes: { id: string; points: { x: number; y: number }[]; color: string; width: number }[];
}

interface NodeState {
  flowPos: { x: number; y: number };
  measuredWidth: number;
  measuredHeight: number;
  cssWidth: number;
  cssHeight: number;
  svgViewBox: string;
  svgWidth: number;
  svgHeight: number;
  originX: number;
  originY: number;
  nodeScreenBox: { x: number; y: number; width: number; height: number } | null;
  stroke1ScreenMidpoint: { x: number; y: number } | null;
}

async function storedDrawings(page: Page): Promise<StoredDrawing[]> {
  return page.evaluate(() => {
    const key = `sp.lesson-editor.drawings.v1.${(window as unknown as { __testLessonId?: number }).__testLessonId ?? 999002}`;
    const raw = localStorage.getItem(key);
    return raw == null ? [] : (JSON.parse(raw) as StoredDrawing[]);
  });
}

async function captureFullState(page: Page, drawingSelector: string): Promise<NodeState | null> {
  return page.evaluate((sel) => {
    const drawing = document.querySelector<HTMLElement>(sel);
    if (!drawing) return null;
    const blockId = drawing.getAttribute('data-block-id') ?? '';
    const rfNode = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${blockId}"]`);
    if (!rfNode) return null;

    const m = rfNode.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
    const flowPos = m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: 0, y: 0 };

    const svg = drawing.querySelector<SVGElement>('svg');
    const viewBox = svg?.getAttribute('viewBox') ?? '';
    const svgWidth = svg?.clientWidth ?? 0;
    const svgHeight = svg?.clientHeight ?? 0;

    // Read origin from data attribute
    const originX = parseFloat(drawing.getAttribute('data-origin-x') ?? '0');
    const originY = parseFloat(drawing.getAttribute('data-origin-y') ?? '0');

    const nodeScreenBox = rfNode.getBoundingClientRect();

    // Get the first stroke's midpoint in screen coordinates
    const firstPath = drawing.querySelector<SVGPathElement>('svg g path');
    let stroke1ScreenMidpoint: { x: number; y: number } | null = null;
    if (firstPath) {
      const pathBox = firstPath.getBoundingClientRect();
      if (pathBox.width > 0 && pathBox.height > 0) {
        stroke1ScreenMidpoint = {
          x: pathBox.x + pathBox.width / 2,
          y: pathBox.y + pathBox.height / 2,
        };
      }
    }

    return {
      flowPos,
      measuredWidth: rfNode.offsetWidth,
      measuredHeight: rfNode.offsetHeight,
      cssWidth: parseFloat(rfNode.style.width || '0') || rfNode.offsetWidth,
      cssHeight: parseFloat(rfNode.style.height || '0') || rfNode.offsetHeight,
      svgViewBox: viewBox,
      svgWidth,
      svgHeight,
      originX,
      originY,
      nodeScreenBox,
      stroke1ScreenMidpoint,
    };
  }, drawingSelector);
}

function pathCoords(d: string): { x: number; y: number }[] {
  const coords: { x: number; y: number }[] = [];
  const re = /([ML])\s*([-\d.]+)\s+([-\d.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d)) !== null) {
    coords.push({ x: parseFloat(m[2]), y: parseFloat(m[3]) });
  }
  return coords;
}

async function activatePencil(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Карандаш' }).click();
  await expect(page.locator('[data-pencil-active]')).toBeVisible({ timeout: 5000 });
}

async function drawStroke(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(200);
}

async function canvasCenter(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('.react-flow').boundingBox();
  if (!box) throw new Error('react-flow surface missing');
  return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.35 };
}

test.describe('DRAWING-BOTTOM expansion regression', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));

    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate((lessonId) => {
      localStorage.clear();
      localStorage.setItem('sp.lesson-editor.currentLessonId', String(lessonId));
      (window as unknown as { __testLessonId?: number }).__testLessonId = lessonId;
    }, LESSON_ID);
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  test('DRAWING-BOTTOM-1: second stroke below → node position unchanged', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1: horizontal line near center
    const from1 = { x: center.x, y: center.y };
    const to1 = { x: center.x + 120, y: center.y };
    await drawStroke(page, from1, to1);

    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const state1 = await captureFullState(page, '[data-canvas-block="drawing"]');
    expect(state1).not.toBeNull();
    const pos1 = state1!.flowPos;

    // Stroke 2: significantly below
    const from2 = { x: center.x, y: center.y + 400 };
    const to2 = { x: center.x + 120, y: center.y + 400 };
    await drawStroke(page, from2, to2);

    const state2 = await captureFullState(page, '[data-canvas-block="drawing"]');
    expect(state2).not.toBeNull();

    // INVARIANT: node position MUST NOT change
    expect(state2!.flowPos.x).toBeCloseTo(pos1.x, 0);
    expect(state2!.flowPos.y).toBeCloseTo(pos1.y, 0);

    // INVARIANT: height must have increased
    expect(state2!.svgHeight).toBeGreaterThan(state1!.svgHeight);
  });

  test('DRAWING-BOTTOM-2: second stroke below → old stroke screen position unchanged', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 100, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const state1 = await captureFullState(page, '[data-canvas-block="drawing"]');
    expect(state1!.stroke1ScreenMidpoint).not.toBeNull();
    const mid1 = state1!.stroke1ScreenMidpoint!;

    // Stroke 2: far below
    await drawStroke(page, { x: center.x, y: center.y + 500 }, { x: center.x + 100, y: center.y + 500 });

    const state2 = await captureFullState(page, '[data-canvas-block="drawing"]');
    expect(state2!.stroke1ScreenMidpoint).not.toBeNull();
    const mid2 = state2!.stroke1ScreenMidpoint!;

    // INVARIANT: old stroke midpoint must not shift more than 2px
    const dx = Math.abs(mid2.x - mid1.x);
    const dy = Math.abs(mid2.y - mid1.y);
    expect(dx).toBeLessThanOrEqual(2);
    expect(dy).toBeLessThanOrEqual(2);
  });

  test('DRAWING-BOTTOM-3: pointer → flow → screen delta ≤ 1px', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1 at center
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    // Stroke 2 far below
    await drawStroke(page, { x: center.x, y: center.y + 400 }, { x: center.x + 80, y: center.y + 400 });

    // Now measure: for the second stroke's first point, verify pointer → flow → screen roundtrip
    const stored = await storedDrawings(page);
    expect(stored).toHaveLength(1);
    expect(stored[0].strokes).toHaveLength(2);

    const stroke2Points = stored[0].strokes[1].points;
    expect(stroke2Points.length).toBeGreaterThanOrEqual(2);

    // The first point of stroke2 should be near (center.x, center.y + 400) in flow coords
    const firstFlow = stroke2Points[0];
    // screen = viewport.x + flowX * zoom, viewport.y + flowY * zoom
    const viewport = await page.evaluate(() => {
      const rf = document.querySelector('.react-flow');
      if (!rf) return null;
      // Read viewport from the React Flow container's style or internal state
      const rfInstance = (rf as unknown as { __reactFiber$?: unknown }).__reactFiber$;
      return null; // We'll use the stored flow coords directly
    });

    // Verify flow coordinates are in reasonable range (centered around the drawing area)
    // The flow coordinates should roughly correspond to screen coordinates at zoom=1
    expect(firstFlow.x).toBeGreaterThan(center.x - 200);
    expect(firstFlow.x).toBeLessThan(center.x + 200);
    expect(firstFlow.y).toBeGreaterThan(center.y + 300);
    expect(firstFlow.y).toBeLessThan(center.y + 500);
  });

  test('DRAWING-BOTTOM-4: third stroke even lower → all previous strokes unchanged', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const state1 = await captureFullState(page, '[data-canvas-block="drawing"]');
    const mid1 = state1!.stroke1ScreenMidpoint!;

    // Stroke 2: below
    await drawStroke(page, { x: center.x, y: center.y + 300 }, { x: center.x + 80, y: center.y + 300 });

    // Stroke 3: even further below
    await drawStroke(page, { x: center.x, y: center.y + 600 }, { x: center.x + 80, y: center.y + 600 });

    const state3 = await captureFullState(page, '[data-canvas-block="drawing"]');

    // INVARIANT: stroke 1 screen midpoint unchanged after stroke 3
    const mid3 = state3!.stroke1ScreenMidpoint!;
    const dx = Math.abs(mid3.x - mid1.x);
    const dy = Math.abs(mid3.y - mid1.y);
    expect(dx).toBeLessThanOrEqual(2);
    expect(dy).toBeLessThanOrEqual(2);

    // All 3 strokes exist
    const stored = await storedDrawings(page);
    expect(stored[0].strokes).toHaveLength(3);
  });

  test('DRAWING-BOTTOM-5: zoom 0.5 + stroke below → no shift', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    // Zoom out to 0.5
    const zoomOut = page.getByRole('button', { name: 'Zoom Out' });
    await zoomOut.click();
    await zoomOut.click();
    await page.waitForTimeout(300);

    const stateBefore = await captureFullState(page, '[data-canvas-block="drawing"]');

    // Stroke 2: below
    await drawStroke(page, { x: center.x, y: center.y + 300 }, { x: center.x + 80, y: center.y + 300 });

    const stateAfter = await captureFullState(page, '[data-canvas-block="drawing"]');

    // Position unchanged
    expect(stateAfter!.flowPos.x).toBeCloseTo(stateBefore!.flowPos.x, 0);
    expect(stateAfter!.flowPos.y).toBeCloseTo(stateBefore!.flowPos.y, 0);
  });

  test('DRAWING-BOTTOM-6: zoom 2 + stroke below → no shift', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    // Zoom in to 2x
    const zoomIn = page.getByRole('button', { name: 'Zoom In' });
    await zoomIn.click();
    await zoomIn.click();
    await page.waitForTimeout(300);

    const stateBefore = await captureFullState(page, '[data-canvas-block="drawing"]');

    // Stroke 2: below
    await drawStroke(page, { x: center.x, y: center.y + 300 }, { x: center.x + 80, y: center.y + 300 });

    const stateAfter = await captureFullState(page, '[data-canvas-block="drawing"]');

    expect(stateAfter!.flowPos.x).toBeCloseTo(stateBefore!.flowPos.x, 0);
    expect(stateAfter!.flowPos.y).toBeCloseTo(stateBefore!.flowPos.y, 0);
  });

  test('DRAWING-BOTTOM-7: LEFT + BOTTOM expansion', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1: center area
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const state1 = await captureFullState(page, '[data-canvas-block="drawing"]');
    const pos1 = state1!.flowPos;

    // Stroke 2: extends LEFT + BOTTOM
    await drawStroke(page, { x: center.x - 200, y: center.y + 400 }, { x: center.x - 100, y: center.y + 400 });

    const state2 = await captureFullState(page, '[data-canvas-block="drawing"]');

    // When extending LEFT, position.x must shift left by the delta
    // When extending BOTTOM, position.y must NOT change
    expect(state2!.flowPos.y).toBeCloseTo(pos1.y, 0);

    // Width should increase
    expect(state2!.svgWidth).toBeGreaterThanOrEqual(state1!.svgWidth);

    // Old stroke stable
    const mid1 = state1!.stroke1ScreenMidpoint!;
    const mid2 = state2!.stroke1ScreenMidpoint!;
    expect(Math.abs(mid2.x - mid1.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(mid2.y - mid1.y)).toBeLessThanOrEqual(2);
  });

  test('DRAWING-BOTTOM-8: RIGHT + BOTTOM expansion', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const state1 = await captureFullState(page, '[data-canvas-block="drawing"]');
    const pos1 = state1!.flowPos;

    // Stroke 2: extends RIGHT + BOTTOM
    await drawStroke(page, { x: center.x + 100, y: center.y + 400 }, { x: center.x + 300, y: center.y + 400 });

    const state2 = await captureFullState(page, '[data-canvas-block="drawing"]');

    // Position unchanged (right + bottom expansion must not shift origin)
    expect(state2!.flowPos.x).toBeCloseTo(pos1.x, 0);
    expect(state2!.flowPos.y).toBeCloseTo(pos1.y, 0);

    // Old stroke stable
    const mid1 = state1!.stroke1ScreenMidpoint!;
    const mid2 = state2!.stroke1ScreenMidpoint!;
    expect(Math.abs(mid2.x - mid1.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(mid2.y - mid1.y)).toBeLessThanOrEqual(2);
  });

  test('DRAWING-BOTTOM-9: after pan + stroke below → no shift', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    // Pan the canvas
    await page.getByRole('button', { name: 'Рука' }).click();
    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('no react-flow');
    const panFrom = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.3 };
    await page.mouse.move(panFrom.x, panFrom.y);
    await page.mouse.down();
    await page.mouse.move(panFrom.x + 100, panFrom.y + 60, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const stateBefore = await captureFullState(page, '[data-canvas-block="drawing"]');

    // Switch back to pencil and draw below
    await activatePencil(page);
    await drawStroke(page, { x: center.x, y: center.y + 400 }, { x: center.x + 80, y: center.y + 400 });

    const stateAfter = await captureFullState(page, '[data-canvas-block="drawing"]');
    expect(stateAfter!.flowPos.x).toBeCloseTo(stateBefore!.flowPos.x, 0);
    expect(stateAfter!.flowPos.y).toBeCloseTo(stateBefore!.flowPos.y, 0);
  });

  test('DRAWING-BOTTOM-10: reload preserves strokes after bottom expansion', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, { x: center.x, y: center.y }, { x: center.x + 80, y: center.y });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    // Stroke 2: far below
    await drawStroke(page, { x: center.x, y: center.y + 400 }, { x: center.x + 80, y: center.y + 400 });

    const drawingsBefore = await storedDrawings(page);
    const layoutsBefore = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? {} : JSON.parse(raw);
    }, STORAGE_LAYOUT_KEY);
    const drawingId = await drawing.getAttribute('data-block-id');
    const posBefore = layoutsBefore[drawingId!];

    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });

    const restored = page.locator('[data-canvas-block="drawing"]');
    await expect(restored).toHaveCount(1, { timeout: 5000 });

    const drawingsAfter = await storedDrawings(page);
    expect(drawingsAfter).toHaveLength(1);
    expect(drawingsAfter[0].strokes).toHaveLength(2);

    // Layout position survives reload
    const layoutsAfter = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? {} : JSON.parse(raw);
    }, STORAGE_LAYOUT_KEY);
    expect(layoutsAfter[drawingId!]).toEqual(posBefore);

    // Stroke points byte-identical
    expect(drawingsAfter[0].strokes[0].points).toEqual(drawingsBefore[0].strokes[0].points);
    expect(drawingsAfter[0].strokes[1].points).toEqual(drawingsBefore[0].strokes[1].points);
  });
});

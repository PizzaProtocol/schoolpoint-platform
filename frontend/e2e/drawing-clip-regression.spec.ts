import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * DRAWING-CLIP regression tests.
 *
 * Verifies that the DrawingView clipPath correctly covers strokes that
 * extend LEFT / UP / RIGHT / DOWN from the fixed origin (i.e. when a new
 * stroke expands bounds in a direction opposite to the first stroke).
 *
 * Each test:
 *  1. draws a first stroke (establishes origin)
 *  2. draws a second stroke that extends bounds in a specific direction
 *  3. asserts the SVG path element exists and the clip rect covers it
 */

const LESSON_ID = 999001;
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
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

async function canvasCenter(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('.react-flow').boundingBox();
  if (!box) throw new Error('react-flow surface missing');
  return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.55 };
}

/**
 * Get SVG geometry for the drawing node: viewBox, clip rect, and path d attributes.
 */
async function svgGeometry(page: Page): Promise<{
  viewBox: string | null;
  clipRect: { x: number; y: number; width: number; height: number } | null;
  paths: string[];
  svgWidth: number;
  svgHeight: number;
} | null> {
  return page.evaluate(() => {
    const svg = document.querySelector<SVGElement>('[data-canvas-block="drawing"] svg');
    if (!svg) return null;
    const viewBox = svg.getAttribute('viewBox');
    const svgWidth = svg.clientWidth || svg.getBoundingClientRect().width;
    const svgHeight = svg.clientHeight || svg.getBoundingClientRect().height;

    let clipRect: { x: number; y: number; width: number; height: number } | null = null;
    const rect = svg.querySelector('clipPath rect');
    if (rect) {
      clipRect = {
        x: parseFloat(rect.getAttribute('x') ?? '0'),
        y: parseFloat(rect.getAttribute('y') ?? '0'),
        width: parseFloat(rect.getAttribute('width') ?? '0'),
        height: parseFloat(rect.getAttribute('height') ?? '0'),
      };
    }

    const pathEls = svg.querySelectorAll('g path');
    const paths: string[] = [];
    pathEls.forEach((p) => {
      const d = p.getAttribute('d');
      if (d) paths.push(d);
    });

    return { viewBox, clipRect, paths, svgWidth, svgHeight };
  });
}

/**
 * Extract all numeric coordinates from SVG path d attribute.
 */
function pathCoords(d: string): { x: number; y: number }[] {
  const coords: { x: number; y: number }[] = [];
  const re = /([ML])\s*([-\d.]+)\s+([-\d.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d)) !== null) {
    coords.push({ x: parseFloat(m[2]), y: parseFloat(m[3]) });
  }
  return coords;
}

test.describe('DRAWING-CLIP regression tests', () => {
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
      // Ensure the lesson ID is set for the test
      localStorage.setItem('sp.lesson-editor.currentLessonId', String(lessonId));
    }, LESSON_ID);
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  test('DRAWING-CLIP-LEFT: second stroke extends LEFT of origin', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1: establishes origin near center
    await drawStroke(page, center, { x: center.x + 100, y: center.y + 50 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    expect(drawings1).toHaveLength(1);
    const originX = Math.min(...drawings1[0].strokes[0].points.map((p) => p.x));

    // Stroke 2: extends LEFT (smaller x than origin)
    await drawStroke(page, { x: center.x - 120, y: center.y - 30 }, { x: center.x - 20, y: center.y + 10 });

    const drawings2 = await storedDrawings(page);
    expect(drawings2).toHaveLength(1);
    expect(drawings2[0].strokes).toHaveLength(2);

    // New stroke has points left of origin
    const minX2 = Math.min(...drawings2[0].strokes[1].points.map((p) => p.x));
    expect(minX2).toBeLessThan(originX);

    // SVG path exists for both strokes
    const geo = await svgGeometry(page);
    expect(geo).not.toBeNull();
    expect(geo!.paths.length).toBeGreaterThanOrEqual(2);

    // Clip rect covers the left-extended bounds
    const clipRect = geo!.clipRect;
    expect(clipRect).not.toBeNull();
    // All path coordinates should be within clip rect
    for (const d of geo!.paths) {
      for (const c of pathCoords(d)) {
        expect(c.x).toBeGreaterThanOrEqual(clipRect!.x - 1);
        expect(c.x).toBeLessThanOrEqual(clipRect!.x + clipRect!.width + 1);
        expect(c.y).toBeGreaterThanOrEqual(clipRect!.y - 1);
        expect(c.y).toBeLessThanOrEqual(clipRect!.y + clipRect!.height + 1);
      }
    }
  });

  test('DRAWING-CLIP-TOP: second stroke extends UP from origin', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1
    await drawStroke(page, center, { x: center.x + 100, y: center.y + 50 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    const originY = Math.min(...drawings1[0].strokes[0].points.map((p) => p.y));

    // Stroke 2: extends UP (smaller y than origin)
    await drawStroke(page, { x: center.x - 20, y: center.y - 130 }, { x: center.x + 80, y: center.y - 30 });

    const drawings2 = await storedDrawings(page);
    expect(drawings2[0].strokes).toHaveLength(2);
    const minY2 = Math.min(...drawings2[0].strokes[1].points.map((p) => p.y));
    expect(minY2).toBeLessThan(originY);

    const geo = await svgGeometry(page);
    expect(geo!.paths.length).toBeGreaterThanOrEqual(2);
    const clipRect = geo!.clipRect!;
    for (const d of geo!.paths) {
      for (const c of pathCoords(d)) {
        expect(c.x).toBeGreaterThanOrEqual(clipRect.x - 1);
        expect(c.x).toBeLessThanOrEqual(clipRect.x + clipRect.width + 1);
        expect(c.y).toBeGreaterThanOrEqual(clipRect.y - 1);
        expect(c.y).toBeLessThanOrEqual(clipRect.y + clipRect.height + 1);
      }
    }
  });

  test('DRAWING-CLIP-TOP-LEFT: stroke extends LEFT + UP', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    await drawStroke(page, center, { x: center.x + 100, y: center.y + 50 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    const originX = Math.min(...drawings1[0].strokes[0].points.map((p) => p.x));
    const originY = Math.min(...drawings1[0].strokes[0].points.map((p) => p.y));

    // Stroke 2: extends LEFT and UP
    await drawStroke(page, { x: center.x - 140, y: center.y - 140 }, { x: center.x - 40, y: center.y - 40 });

    const drawings2 = await storedDrawings(page);
    expect(drawings2[0].strokes).toHaveLength(2);
    expect(Math.min(...drawings2[0].strokes[1].points.map((p) => p.x))).toBeLessThan(originX);
    expect(Math.min(...drawings2[0].strokes[1].points.map((p) => p.y))).toBeLessThan(originY);

    const geo = await svgGeometry(page);
    expect(geo!.paths.length).toBeGreaterThanOrEqual(2);
    const clipRect = geo!.clipRect!;
    for (const d of geo!.paths) {
      for (const c of pathCoords(d)) {
        expect(c.x).toBeGreaterThanOrEqual(clipRect.x - 1);
        expect(c.x).toBeLessThanOrEqual(clipRect.x + clipRect.width + 1);
        expect(c.y).toBeGreaterThanOrEqual(clipRect.y - 1);
        expect(c.y).toBeLessThanOrEqual(clipRect.y + clipRect.height + 1);
      }
    }
  });

  test('DRAWING-CLIP-RIGHT: stroke extends RIGHT beyond existing bounds', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    await drawStroke(page, center, { x: center.x + 50, y: center.y + 50 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    const maxX1 = Math.max(...drawings1[0].strokes[0].points.map((p) => p.x));

    // Stroke 2: extends RIGHT
    await drawStroke(page, { x: center.x + 60, y: center.y }, { x: center.x + 200, y: center.y + 50 });

    const drawings2 = await storedDrawings(page);
    expect(drawings2[0].strokes).toHaveLength(2);
    expect(Math.max(...drawings2[0].strokes[1].points.map((p) => p.x))).toBeGreaterThan(maxX1);

    const geo = await svgGeometry(page);
    expect(geo!.paths.length).toBeGreaterThanOrEqual(2);
    const clipRect = geo!.clipRect!;
    for (const d of geo!.paths) {
      for (const c of pathCoords(d)) {
        expect(c.x).toBeGreaterThanOrEqual(clipRect.x - 1);
        expect(c.x).toBeLessThanOrEqual(clipRect.x + clipRect.width + 1);
      }
    }
  });

  test('DRAWING-CLIP-BOTTOM: stroke extends DOWN', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    await drawStroke(page, center, { x: center.x + 100, y: center.y + 10 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    const maxY1 = Math.max(...drawings1[0].strokes[0].points.map((p) => p.y));

    // Stroke 2: extends DOWN
    await drawStroke(page, { x: center.x, y: center.y + 20 }, { x: center.x + 80, y: center.y + 160 });

    const drawings2 = await storedDrawings(page);
    expect(drawings2[0].strokes).toHaveLength(2);
    expect(Math.max(...drawings2[0].strokes[1].points.map((p) => p.y))).toBeGreaterThan(maxY1);

    const geo = await svgGeometry(page);
    expect(geo!.paths.length).toBeGreaterThanOrEqual(2);
    const clipRect = geo!.clipRect!;
    for (const d of geo!.paths) {
      for (const c of pathCoords(d)) {
        expect(c.y).toBeGreaterThanOrEqual(clipRect.y - 1);
        expect(c.y).toBeLessThanOrEqual(clipRect.y + clipRect.height + 1);
      }
    }
  });

  test('DRAWING-CLIP-ALL-DIRECTIONS: stroke extends in ALL directions', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Small initial stroke at center
    await drawStroke(page, center, { x: center.x + 10, y: center.y + 10 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    const b1 = drawings1[0].strokes[0].points;
    const origMinX = Math.min(...b1.map((p) => p.x));
    const origMinY = Math.min(...b1.map((p) => p.y));
    const origMaxX = Math.max(...b1.map((p) => p.x));
    const origMaxY = Math.max(...b1.map((p) => p.y));

    // Stroke 2: much larger, extends in ALL directions from the origin
    await drawStroke(
      page,
      { x: center.x - 150, y: center.y - 150 },
      { x: center.x + 200, y: center.y + 200 },
    );

    const drawings2 = await storedDrawings(page);
    expect(drawings2[0].strokes).toHaveLength(2);

    const b2 = drawings2[0].strokes[1].points;
    expect(Math.min(...b2.map((p) => p.x))).toBeLessThan(origMinX);
    expect(Math.min(...b2.map((p) => p.y))).toBeLessThan(origMinY);
    expect(Math.max(...b2.map((p) => p.x))).toBeGreaterThan(origMaxX);
    expect(Math.max(...b2.map((p) => p.y))).toBeGreaterThan(origMaxY);

    // All stroke coordinates fit inside the clip rect
    const geo = await svgGeometry(page);
    expect(geo!.paths.length).toBeGreaterThanOrEqual(2);
    const clipRect = geo!.clipRect!;
    for (const d of geo!.paths) {
      for (const c of pathCoords(d)) {
        expect(c.x).toBeGreaterThanOrEqual(clipRect.x - 1);
        expect(c.x).toBeLessThanOrEqual(clipRect.x + clipRect.width + 1);
        expect(c.y).toBeGreaterThanOrEqual(clipRect.y - 1);
        expect(c.y).toBeLessThanOrEqual(clipRect.y + clipRect.height + 1);
      }
    }

    // Origin stays the same
    const layouts = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? {} : (JSON.parse(raw) as Record<string, { x: number; y: number }>);
    }, STORAGE_LAYOUT_KEY);
    const drawingId = (await drawing.getAttribute('data-block-id'))!;
    expect(layouts[drawingId].x).toBeCloseTo(origMinX, 0);
    expect(layouts[drawingId].y).toBeCloseTo(origMinY, 0);
  });

  test('DRAWING-CLIP-EXISTING-STABLE: existing stroke coords unchanged after expansion', async ({ page }) => {
    await activatePencil(page);
    const center = await canvasCenter(page);

    // Stroke 1: a diagonal line
    await drawStroke(page, center, { x: center.x + 100, y: center.y + 80 });
    const drawing = page.locator('[data-canvas-block="drawing"]');
    await expect(drawing).toHaveCount(1, { timeout: 5000 });

    const drawings1 = await storedDrawings(page);
    const stroke1PointsBefore = JSON.parse(JSON.stringify(drawings1[0].strokes[0].points));

    // Stroke 2: extends LEFT + UP
    await drawStroke(page, { x: center.x - 100, y: center.y - 100 }, { x: center.x - 10, y: center.y - 10 });

    const drawings2 = await storedDrawings(page);
    const stroke1PointsAfter = drawings2[0].strokes[0].points;

    // Stroke 1 points are byte-identical
    expect(stroke1PointsAfter).toEqual(stroke1PointsBefore);
  });
});

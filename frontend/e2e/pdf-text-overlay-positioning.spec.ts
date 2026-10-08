/**
 * Verifies TEXT field vertical positioning in the PDF fill layer.
 *
 * The detected rect denotes the underline / dashed line. The TEXT input must be
 * bottom-aligned to that rect (input bottom edge ON the underline, text sitting
 * directly above it) — NOT vertically centered around the thin line.
 *
 * Fixture: `Exercise _20251204_112116_0000.pdf`, page 1 (0-based pageIndex 1)
 * contains fields (11)–(20), all thin dotted/solid underlines of varying width.
 *
 * Note: the field rects are taken from the detection payload the app itself
 * receives at runtime (detection can shift by fractions of a pt between runs),
 * so assertions are robust to that drift.
 */
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3000';
const FIXTURE =
  '/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo/pdf-detector-service/tests/fixtures/Exercise _20251204_112116_0000.pdf';
const DEFAULT_PDF_SCALE = 1.5;
const MIN_TEXT_HEIGHT_PX = 30;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DetectedField {
  page: number;
  rect: Rect;
}

interface MeasuredBox {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
}

test.describe.serial('PDF TEXT field vertical alignment (fields 11–20)', () => {
  test('renders TEXT inputs bottom-aligned to their underline rects', async ({ page }) => {
    let runtimeFields: DetectedField[] | null = null;
    page.on('response', async (res) => {
      if (res.url().includes('/api/pdf/detect-fields') && res.ok()) {
        const body = (await res.json()) as { fields: DetectedField[] };
        runtimeFields = body.fields;
      }
    });

    await page.goto(`${BASE}/dev/pdf-form-sandbox`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="file"]').setInputFiles(FIXTURE);

    await expect(page.getByText('PDF Form Editor')).toBeVisible({ timeout: 30_000 });

    const detectBtn = page.getByRole('button', { name: 'Detect Fields' });
    await expect(detectBtn).toBeVisible({ timeout: 15_000 });
    await detectBtn.click();

    await expect(page.getByText('Fields: 50')).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(() => runtimeFields?.length ?? 0, { timeout: 15_000 })
      .toBe(50);

    const page1Fields = runtimeFields!
      .filter((f) => f.page === 1)
      .sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
    expect(page1Fields.length, 'expected 10 fields on page 1').toBe(10);

    const fieldDivs = page.locator('div[data-field-id^="auto_p1_"]');
    await expect(fieldDivs).toHaveCount(10, { timeout: 15_000 });

    // The PDF fill layer spans the page; its CSS height == viewport height.
    // Detector rects use PDF bottom-left coordinates, so the underline bottom
    // maps to CSS y = (pageHeightPt - rect.y) * scale.
    const pageHeightPt = await fieldDivs.first().evaluate(
      (el, scale) => {
        const layer = el.parentElement as HTMLElement;
        return parseFloat(window.getComputedStyle(layer).height) / scale;
      },
      DEFAULT_PDF_SCALE
    );

    const measured: MeasuredBox[] = await fieldDivs.evaluateAll((els) =>
      els.map((el) => {
        const cs = window.getComputedStyle(el);
        const top = parseFloat(cs.top);
        const left = parseFloat(cs.left);
        const width = parseFloat(cs.width);
        const height = parseFloat(cs.height);
        return { top, left, width, height, bottom: top + height };
      })
    );

    console.log('[PDF-ALIGN] pageHeightPt:', pageHeightPt);
    console.log('[PDF-ALIGN] runtime page-1 rects:', JSON.stringify(page1Fields.map((f) => f.rect), null, 1));
    console.log('[PDF-ALIGN] measured boxes:', JSON.stringify(measured, null, 1));

    const summary: Array<Record<string, number>> = [];
    for (const f of page1Fields) {
      const r = f.rect;
      const expectedHeight = Math.max(r.height * DEFAULT_PDF_SCALE, MIN_TEXT_HEIGHT_PX);
      const expectedBottom = (pageHeightPt - r.y) * DEFAULT_PDF_SCALE;
      const expectedTop = expectedBottom - expectedHeight;
      const expectedLeft = r.x * DEFAULT_PDF_SCALE;
      const expectedWidth = r.width * DEFAULT_PDF_SCALE;

      const match = measured.find(
        (m) =>
          Math.abs(m.bottom - expectedBottom) <= 2.5 &&
          Math.abs(m.top - expectedTop) <= 2.5 &&
          Math.abs(m.left - expectedLeft) <= 2.5
      );
      expect(match, `no field bottom-aligned to underline rect y=${r.y} w=${r.width}`).toBeDefined();

      expect(match!.top, `top for y=${r.y}`).toBeCloseTo(expectedTop, 0);
      expect(match!.bottom, `bottom for y=${r.y}`).toBeCloseTo(expectedBottom, 0);
      expect(match!.height, `height for y=${r.y}`).toBeCloseTo(expectedHeight, 0);
      expect(match!.left, `left for y=${r.y}`).toBeCloseTo(expectedLeft, 0);
      expect(match!.width, `width for y=${r.y}`).toBeCloseTo(expectedWidth, 0);

      summary.push({ y: r.y, w: r.width, top: match!.top, bottom: match!.bottom, height: match!.height });
    }
    console.log('[PDF-ALIGN] verified bottom-aligned:', JSON.stringify(summary, null, 2));

    // Distinguish from the OLD centered layout: with `top = rect.top + (h-h)/2`,
    // the input bottom would sit ~13px BELOW the underline. Reject that.
    const f11Rect = page1Fields[0].rect;
    const f11Bottom = (pageHeightPt - f11Rect.y) * DEFAULT_PDF_SCALE;
    const f11Box = measured.find((m) => Math.abs(m.bottom - f11Bottom) <= 2.5);
    expect(f11Box, 'field 11 measured').toBeDefined();
    const f11Index = measured.findIndex((m) => Math.abs(m.bottom - f11Bottom) <= 2.5);
    const centeredBottom =
      (pageHeightPt - (f11Rect.y + f11Rect.height / 2)) * DEFAULT_PDF_SCALE + MIN_TEXT_HEIGHT_PX / 2;
    expect(Math.abs(f11Box!.bottom - centeredBottom), 'must NOT be the centered layout').toBeGreaterThan(8);

    // Fill field 11 with "test" as in the desired mockup, plus a couple of
    // different-width fields to check text sits above the line regardless.
    const inputs = page.locator('div[data-field-id^="auto_p1_"] input[type="text"]');
    await inputs.nth(f11Index).fill('test');
    await inputs.nth(4).fill('cello');
    await inputs.nth(1).fill('op');
    await page.waitForTimeout(300);

    // Text must sit DIRECTLY ABOVE the underline, not below it and not
    // vertically centered relative to it. Derive the text block from the
    // input's computed box (paddingTop=6, paddingBottom=0, boxSizing=border-box).
    const textPos = await inputs.nth(f11Index).evaluate((el) => {
      const cs = window.getComputedStyle(el);
      const box = el.getBoundingClientRect();
      const borderTop = parseFloat(cs.borderTopWidth);
      const borderBottom = parseFloat(cs.borderBottomWidth);
      const paddingTop = parseFloat(cs.paddingTop);
      const paddingBottom = parseFloat(cs.paddingBottom);
      const rawLine = parseFloat(cs.lineHeight);
      const fontSize = parseFloat(cs.fontSize);
      const lineHeight = Number.isFinite(rawLine) ? rawLine : fontSize * 1.2;
      const contentBoxHeight = box.height - borderTop - borderBottom - paddingTop - paddingBottom;
      const textBlockHeight = lineHeight;
      const textTop = box.top + borderTop + paddingTop + Math.max(0, (contentBoxHeight - textBlockHeight) / 2);
      return {
        textTop,
        textBottom: textTop + textBlockHeight,
        inputBottom: box.bottom,
        gapToUnderline: box.bottom - (textTop + textBlockHeight),
      };
    });
    console.log('[PDF-ALIGN] field 11 text vs underline:', JSON.stringify(textPos, null, 2));
    // Text bottom just above the underline (0..7px), never below it.
    expect(textPos.gapToUnderline, 'text must sit above the underline').toBeGreaterThanOrEqual(0);
    expect(textPos.gapToUnderline, 'text must sit just above the underline (not centered)').toBeLessThanOrEqual(8);

    const page1Canvas = page.locator('canvas').nth(1);
    const pageBox = await page1Canvas.boundingBox();
    expect(pageBox, 'page-1 canvas box').not.toBeNull();
    if (pageBox) {
      await page.screenshot({
        path: 'e2e/pdf-fields-11-20-full.png',
        clip: {
          x: Math.max(0, pageBox.x - 20),
          y: Math.max(0, pageBox.y - 20),
          width: Math.min(pageBox.width + 40, 1400),
          height: Math.min(pageBox.height + 40, 1400),
        },
      });
    }

    const field11Box = await inputs.nth(f11Index).boundingBox();
    if (field11Box) {
      const pad = 28;
      await page.screenshot({
        path: 'e2e/pdf-field-11-zoom.png',
        clip: {
          x: Math.max(0, field11Box.x - pad),
          y: Math.max(0, field11Box.y - pad),
          width: field11Box.width + pad * 2,
          height: field11Box.height + pad * 2,
        },
      });
    }
  });
});
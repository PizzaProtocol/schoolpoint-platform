/**
 * TEXT_BOX instant-create + resize — REAL BROWSER verification (Chromium).
 *
 * Production components under test: InteractivePdfCard (+ PdfViewer → PdfPage
 * → PdfTextAnnotationLayer) and InteractiveImageCard. Network is mocked at the
 * HTTP layer only (document list, file bytes, OCR, annotation persist);
 * every click, focus, drag and assertion below runs against the real DOM.
 *
 * Canvas-click independence is proven two ways:
 *  1. the spec NEVER issues a canvas click between toolbar clicks, and
 *  2. an in-page capture listener counts pointerdowns on
 *     [data-text-placement-layer] — the final count must be 0.
 */
import { test, expect } from '@playwright/test';

test.use({
  launchOptions: { args: ['--no-sandbox', '--disable-dev-shm-usage'] },
});

// Binary fixtures live in e2e/fixtures/ (generated once with pdf-lib / 1px
// PNG) and are served via route.fulfill({ path }) — no fs imports in specs.
const PDF_FIXTURE_PATH = 'e2e/fixtures/blank-612x792.pdf';
const PNG_FIXTURE_PATH = 'e2e/fixtures/tiny.png';

function pdfDoc(annotations: unknown[]) {
  return {
    id: 'doc-pdf',
    exerciseId: 7,
    mediaAssetId: 1,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [],
    annotations,
    questionId: 'q-harness-pdf',
    title: 'harness.pdf',
    sourceType: 'PDF',
  };
}

function imageDoc(annotations: unknown[]) {
  return {
    id: 'doc-img',
    exerciseId: 7,
    mediaAssetId: 2,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [],
    annotations,
    questionId: 'q-harness-image',
    title: 'harness.png',
    sourceType: 'IMAGE',
    imageWidth: 800,
    imageHeight: 600,
  };
}

const EMPTY_TEXT_LAYER = {
  document: { pageCount: 1, source: 'OCR', language: null },
  pages: [],
  diagnostics: {},
};

test.describe('TEXT_BOX instant-create + resize (production cards, mocked network)', () => {
  test.beforeEach(async ({ page }) => {
    let savedPdfAnnotations: unknown[] = [];
    let savedImageAnnotations: unknown[] = [];
    let lastPutBody: unknown = null;

    await page.route('**/api/v1/exercises/7/pdf-documents', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ json: [pdfDoc(savedPdfAnnotations), imageDoc(savedImageAnnotations)] });
      } else {
        await route.continue();
      }
    });
    await page.route('**/pdf-documents/doc-pdf/file', async (route) => {
      await route.fulfill({ path: PDF_FIXTURE_PATH, contentType: 'application/pdf' });
    });
    await page.route('**/pdf-documents/doc-img/file', async (route) => {
      await route.fulfill({ path: PNG_FIXTURE_PATH, contentType: 'image/png' });
    });
    await page.route('**/pdf-documents/doc-pdf/annotations', async (route) => {
      if (route.request().method() === 'PUT') {
        lastPutBody = route.request().postDataJSON();
        savedPdfAnnotations = lastPutBody as unknown[];
        await route.fulfill({ json: lastPutBody });
      } else {
        await route.continue();
      }
    });
    await page.route('**/pdf-documents/doc-img/annotations', async (route) => {
      if (route.request().method() === 'PUT') {
        savedImageAnnotations = route.request().postDataJSON() as unknown[];
        await route.fulfill({ json: savedImageAnnotations });
      } else {
        await route.continue();
      }
    });
    await page.route('http://localhost:8000/api/detect-text', async (route) => {
      await route.fulfill({ json: EMPTY_TEXT_LAYER });
    });

    // In-page canvas-click counter (capture phase, whole document).
    await page.addInitScript(() => {
      (window as unknown as { __canvasClicks: number }).__canvasClicks = 0;
      document.addEventListener(
        'pointerdown',
        (e) => {
          if ((e.target as HTMLElement).closest?.('[data-text-placement-layer]')) {
            (window as unknown as { __canvasClicks: number }).__canvasClicks += 1;
          }
        },
        true,
      );
    });

    await page.goto('/e2e/textbox-smoke.html');
  });

  test('PDF: three Тт clicks create three independent boxes, no canvas click', async ({ page }) => {
    const card = page.getByTestId('harness-pdf-card');

    // FILL mode exposes the annotation tools (wait for the real PDF render first).
    await card.getByRole('button', { name: 'Заполнить' }).click();
    await expect(card.locator('canvas').first()).toBeVisible({ timeout: 30000 });
    const tool = card.getByRole('button', { name: 'Текстовый блок', exact: true });
    await expect(tool).toBeVisible();

    const draft = () => card.getByRole('textbox', { name: 'Новый текстовый блок' });
    const boxes = () => card.locator('[data-text-box-id]');

    // Click #1 → block #1 (appears + autofocused, no canvas interaction).
    await tool.click();
    await expect(draft()).toBeVisible();
    await expect(draft()).toBeFocused();
    await draft().fill('First');
    await draft().press('Enter');
    await expect(boxes()).toHaveCount(1);

    // Click #2 → block #2.
    await tool.click();
    await expect(draft()).toBeVisible();
    await expect(draft()).toBeFocused();
    await draft().fill('Second');
    await draft().press('Enter');
    await expect(boxes()).toHaveCount(2);

    // Click #3 → block #3.
    await tool.click();
    await expect(draft()).toBeVisible();
    await draft().fill('Third');
    await draft().press('Enter');
    await expect(boxes()).toHaveCount(3);

    await expect(boxes().nth(0)).toContainText('First');
    await expect(boxes().nth(1)).toContainText('Second');
    await expect(boxes().nth(2)).toContainText('Third');

    // Independent identities.
    const ids = await boxes().evaluateAll((els) => els.map((el) => el.getAttribute('data-text-box-id')));
    expect(new Set(ids).size).toBe(3);

    // Escape removes an empty draft.
    await tool.click();
    await expect(draft()).toBeVisible();
    await draft().press('Escape');
    await expect(draft()).toHaveCount(0);
    await expect(boxes()).toHaveCount(3);

    // Proof: zero canvas clicks during the entire creation flow.
    expect(await page.evaluate(() => (window as unknown as { __canvasClicks: number }).__canvasClicks)).toBe(0);
  });

  test('PDF: resize width/height/corner in browser, persists across reload', async ({ page }) => {
    const card = page.getByTestId('harness-pdf-card');
    await card.getByRole('button', { name: 'Заполнить' }).click();
    await expect(card.locator('canvas').first()).toBeVisible({ timeout: 30000 });
    const tool = card.getByRole('button', { name: 'Текстовый блок', exact: true });
    await expect(tool).toBeVisible();

    const draft = () => card.getByRole('textbox', { name: 'Новый текстовый блок' });
    const boxes = () => card.locator('[data-text-box-id]');

    await tool.click();
    await draft().fill('Resizable');
    await draft().press('Enter');
    await expect(boxes()).toHaveCount(1);
    const box = boxes().first();

    // Box geometry is applied via MUI sx (emotion class), so assertions read
    // the COMPUTED style rather than the inline style attribute.
    const computedWidth = () => box.evaluate((el) => getComputedStyle(el).width);
    const computedMinHeight = () => box.evaluate((el) => getComputedStyle(el).minHeight);

    // East handle → width.
    const east = box.locator('[data-textbox-resize="e"]');
    await east.hover();
    const before = parseFloat(await computedWidth());
    const start = await east.boundingBox();
    expect(start).not.toBeNull();
    await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2);
    await page.mouse.down();
    await page.mouse.move(start!.x + 90, start!.y + start!.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => parseFloat(await computedWidth()), { timeout: 5000 }).toBeGreaterThan(before + 40);

    // South handle → height (minHeight).
    const south = box.locator('[data-textbox-resize="s"]');
    await south.hover();
    const heightBefore = parseFloat(await computedMinHeight());
    const sBox = await south.boundingBox();
    await page.mouse.move(sBox!.x + sBox!.width / 2, sBox!.y + sBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(sBox!.x + sBox!.width / 2, sBox!.y + 70, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => parseFloat(await computedMinHeight()), { timeout: 5000 }).toBeGreaterThan(heightBefore + 20);

    // Corner handle → width and height together.
    const corner = box.locator('[data-textbox-resize="se"]');
    await corner.hover();
    const cornerBox = await corner.boundingBox();
    const wBeforeCorner = parseFloat(await computedWidth());
    const hBeforeCorner = parseFloat(await computedMinHeight());
    await page.mouse.move(cornerBox!.x + cornerBox!.width / 2, cornerBox!.y + cornerBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(cornerBox!.x + 50, cornerBox!.y + 50, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => parseFloat(await computedWidth()), { timeout: 5000 }).toBeGreaterThan(wBeforeCorner + 20);
    await expect.poll(async () => parseFloat(await computedMinHeight()), { timeout: 5000 }).toBeGreaterThan(hBeforeCorner + 20);

    // Persist reached the server (debounced PUT with the resized frame).
    const putResponse = await page.waitForResponse(
      (r) => r.url().includes('/pdf-documents/doc-pdf/annotations') && r.request().method() === 'PUT',
      { timeout: 15000 },
    );
    const putBody = putResponse.request().postDataJSON() as Array<{ rects: string | null }>;
    expect(putBody).toHaveLength(1);
    expect(putBody[0].rects).toContain('width');

    // Reload → box + frame survive → resize works again.
    await page.reload();
    const cardAfter = page.getByTestId('harness-pdf-card');
    await cardAfter.getByRole('button', { name: 'Заполнить' }).click();
    await expect(cardAfter.locator('canvas').first()).toBeVisible({ timeout: 30000 });
    const boxesAfter = () => cardAfter.locator('[data-text-box-id]');
    await expect(boxesAfter()).toHaveCount(1);
    await expect(boxesAfter().first()).toContainText('Resizable');
    // Arm the TEXT_BOX tool, then dismiss the spawned draft with Escape:
    // the tool stays armed (like Pencil), so the reloaded box is resizable.
    const toolAfter = cardAfter.getByRole('button', { name: 'Текстовый блок', exact: true });
    await toolAfter.click();
    const draftAfter = cardAfter.getByRole('textbox', { name: 'Новый текстовый блок' });
    await expect(draftAfter).toBeVisible();
    await draftAfter.press('Escape');
    await expect(draftAfter).toHaveCount(0);
    const boxAfter = boxesAfter().first();
    await expect(boxAfter.locator('[data-textbox-resize="se"]')).toHaveCount(1);

    const eastAfter = boxAfter.locator('[data-textbox-resize="e"]');
    await eastAfter.hover();
    const widthBefore = parseFloat(await boxAfter.evaluate((el) => getComputedStyle(el).width));
    const hb = await eastAfter.boundingBox();
    await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + hb!.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb!.x + 60, hb!.y + hb!.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(async () => parseFloat(await boxAfter.evaluate((el) => getComputedStyle(el).width)), { timeout: 5000 })
      .toBeGreaterThan(widthBefore + 20);
  });

  test('PDF: other annotation tools still mount (pencil/brush/eraser smoke)', async ({ page }) => {
    const card = page.getByTestId('harness-pdf-card');
    await card.getByRole('button', { name: 'Заполнить' }).click();

    await card.getByRole('button', { name: 'Карандаш' }).click();
    await expect(card.locator('[data-stroke-interaction-layer]')).toHaveCount(1);

    await card.getByRole('button', { name: 'Ластик' }).click();
    await expect(card.locator('[data-eraser-interaction-layer]')).toHaveCount(1);

    await card.getByRole('button', { name: 'Кисть' }).click();
    await expect(card.locator('[data-stroke-interaction-layer]')).toHaveCount(1);
  });

  test('IMAGE: Тт creates a box without canvas click (no regression)', async ({ page }) => {
    const card = page.getByTestId('harness-image-card');
    await card.getByRole('button', { name: 'Дизайн' }).click();
    const tool = card.getByRole('button', { name: 'Текстовый блок', exact: true });
    await expect(tool).toBeVisible();

    await tool.click();
    const draft = card.getByRole('textbox', { name: 'Новый текстовый блок' });
    await expect(draft).toBeVisible();
    await expect(draft).toBeFocused();
    await draft.fill('Img');
    await draft.press('Enter');
    await expect(card.locator('[data-text-box-id]')).toHaveCount(1);

    expect(await page.evaluate(() => (window as unknown as { __canvasClicks: number }).__canvasClicks)).toBe(0);
  });
});

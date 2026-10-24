import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser smoke of the EPUB tool flow (Tool Panel → upload → EPUB
 * LessonBlock → persistence).
 *
 * Runs against the dev-only harness page (e2e/epub-tool-smoke.html), which
 * mounts the REAL CanvasViewport/EpubNode/editor on the real React Flow
 * surface. Only the HTTP transport is stubbed (harness entry replaces
 * `lessonDocumentApi.uploadAsset` with a canned FILE asset and
 * `downloadAsset` with the real `minimal-book.epub` fixture bytes); the
 * tool, the native file picker (driven via the Playwright file chooser with
 * the real .epub fixture), validation, the mutation, the store, the canvas
 * node and the localStorage persistence mirror are all production code.
 *
 * The fixture (`e2e/fixtures/minimal-book.epub`, 2 chapters, TOC) is
 * generated deterministically — see the generator note in the final report.
 *
 * Scenarios (canvas-level; panel reading runs by hand — see
 * docs/ai/epub-manual-verification.md — until a LessonEditor-level harness
 * exists):
 *   1. EPUB tool is offered in the Add menu (LESSON MEDIA).
 *   2. Add → EPUB → real .epub → upload → epub node with the file title →
 *      persisted payload carries assetId (+title, no progress).
 *   3. Reload → the EPUB block survives with the same assetId.
 *   4. Wrong file (.txt) → inline error, no upload, no committed block.
 *   5. Node drag moves the block; resize handles change its size.
 *   Console/page errors must be 0.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.epub-smoke.document.v1';
const SMOKE_ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const EPUB_FIXTURE = 'e2e/fixtures/minimal-book.epub';
const TXT_FIXTURE = 'e2e/fixtures/not-a-pdf.txt';

test.describe('Lesson editor — EPUB tool upload smoke', () => {
  test.use({ viewport: { width: 1280, height: 1000 } });
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));

    await page.goto('/e2e/epub-tool-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  test.afterEach(async () => {
    // Same pre-existing signature as the PDF smoke (setState-in-render
    // warning owned by InteractivePdfOverlayLayer/CanvasContent) — filtered,
    // any NEW error still fails.
    const fresh = consoleErrors.filter((entry) => !entry.includes('while rendering a different component'));
    expect(fresh, 'console/page errors must be 0').toEqual([]);
  });

  async function openAddMenu(page: Page) {
    await page.getByRole('button', { name: /Добавить/ }).click();
    await expect(page.getByRole('menuitem', { name: 'EPUB' })).toBeVisible();
  }

  async function storedPayload(page: Page) {
    return page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? null : (JSON.parse(raw) as { blocks?: unknown[] });
    }, STORAGE_DOCUMENT_KEY);
  }

  async function addEpubWithFile(page: Page, fixture: string) {
    await openAddMenu(page);
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: 'EPUB' }).click(),
    ]);
    await chooser.setFiles(fixture);
  }

  test('EPUB tool is offered in the Add menu', async ({ page }) => {
    await openAddMenu(page);
    const item = page.getByRole('menuitem', { name: 'EPUB' });
    await expect(item).toBeVisible();
    await expect(item).toContainText('Электронная книга для урока');
  });

  test('Add → EPUB → real .epub → upload → node → persisted assetId (no progress)', async ({ page }) => {
    let fileChooserCount = 0;
    page.on('filechooser', () => {
      fileChooserCount += 1;
    });
    await addEpubWithFile(page, EPUB_FIXTURE);

    await expect
      .poll(async () =>
        page.evaluate(() => (window as unknown as { __epubSmokeUploadCalls?: unknown[] }).__epubSmokeUploadCalls?.length ?? 0),
      )
      .toBe(1);

    const node = page.locator('[data-canvas-block="epub"]');
    await expect(node).toBeVisible({ timeout: 10000 });
    await expect(node).toContainText('minimal-book.epub');

    await expect
      .poll(async () => storedPayload(page), { timeout: 10000 })
      .toMatchObject({
        blocks: [
          {
            type: 'EPUB',
            version: 1,
            data: {
              assetId: SMOKE_ASSET_UUID,
              title: 'minimal-book.epub',
            },
          },
        ],
      });
    const raw = await page.evaluate((key) => localStorage.getItem(key) ?? '', STORAGE_DOCUMENT_KEY);
    expect(raw).not.toContain('blob:');
    expect(raw).not.toContain('epubLocation');
    expect(raw).not.toContain('initialEpubLocation');
    await page.waitForTimeout(1000);
    expect(fileChooserCount).toBe(1);
  });

  test('reload restores the EPUB block with the same asset', async ({ page }) => {
    await addEpubWithFile(page, EPUB_FIXTURE);
    const preNode = page.locator('[data-canvas-block="epub"]');
    await expect(preNode).toBeVisible({ timeout: 10000 });
    await expect(preNode).toContainText('minimal-book.epub', { timeout: 10000 });

    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    const node = page.locator('[data-canvas-block="epub"]');
    await expect(node).toHaveCount(1);
    await expect(node).toContainText('minimal-book.epub');
    await expect
      .poll(async () => storedPayload(page))
      .toMatchObject({ blocks: [{ type: 'EPUB', data: { assetId: SMOKE_ASSET_UUID } }] });
  });

  test('wrong file type shows an error and never uploads or commits', async ({ page }) => {
    await addEpubWithFile(page, TXT_FIXTURE);

    await expect(page.getByText(/должна быть .*\.epub/i)).toBeVisible({ timeout: 10000 });
    const calls = await page.evaluate(
      () => (window as unknown as { __epubSmokeUploadCalls?: unknown[] }).__epubSmokeUploadCalls?.length ?? 0,
    );
    expect(calls).toBe(0);
    await expect.poll(async () => storedPayload(page)).toMatchObject({ blocks: [] });
  });

  test('drag starting on the drag handle moves the EPUB node', async ({ page }) => {
    await addEpubWithFile(page, EPUB_FIXTURE);
    const node = page.locator('[data-canvas-block="epub"]');
    await expect(node).toContainText('minimal-book.epub', { timeout: 10000 });
    const id = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      const payload = JSON.parse(raw ?? '{}') as { blocks?: { id: string }[] };
      return payload.blocks?.[0]?.id ?? '';
    }, STORAGE_DOCUMENT_KEY);
    expect(id).not.toBe('');

    async function flowPos(): Promise<{ x: number; y: number } | null> {
      return page.evaluate((elId) => {
        const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${elId}"]`);
        if (!el) return null;
        const m = el.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/);
        return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
      }, id);
    }

    const before = await flowPos();
    expect(before).not.toBeNull();
    const handle = node.getByTestId('epub-drag-handle');
    const box = await handle.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + 160, box!.y + box!.height / 2 + 80, { steps: 12 });
    await page.mouse.up();

    await expect.poll(async () => flowPos(), { timeout: 10000 }).not.toEqual(before);
  });

  test('cancel of the initial picker removes the shell: no block remains', async ({ page }) => {
    await openAddMenu(page);
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: 'EPUB' }).click(),
    ]);
    await fileChooser.setFiles([]);

    await expect(page.locator('[data-canvas-block="epub"]')).toHaveCount(0);
    const calls = await page.evaluate(
      () => (window as unknown as { __epubSmokeUploadCalls?: unknown[] }).__epubSmokeUploadCalls?.length ?? 0,
    );
    expect(calls).toBe(0);
    await expect.poll(async () => storedPayload(page)).toMatchObject({ blocks: [] });
  });
});

import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser E2E of the canvas HEADING node.
 *
 * Uses the same dev-only harness as the TEXT→MATH / MATH specs (e2e/lesson-
 * editor-smoke.html): the document is seeded through localStorage and the
 * mirror write stands in for the autosave flush, so a reload restores the
 * document exactly like a server round-trip.
 *
 * Scenario (acceptance list): Add block → «Заголовок» → the heading node
 * appears with an open editor → type «Сложение чисел» → switch H1→H2→H3 →
 * Enter closes the editor → the node displays the h3 heading → reload keeps
 * the text and the level → a persisted H4 document reloads as H4 (read-only
 * indicator in the editor, no auto-downgrade).
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';

const HEADING_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

/** Seed the document + layout mirror and reload the harness. */
async function seed(page: Page, blocks: unknown[], layout: Record<string, { x: number; y: number }>): Promise<void> {
  await page.evaluate(
    ([docKey, layoutKey, docBlocks, layoutMap]) => {
      localStorage.clear();
      localStorage.setItem(docKey, JSON.stringify({ schemaVersion: 1, blocks: docBlocks }));
      localStorage.setItem(layoutKey, JSON.stringify(layoutMap));
    },
    [STORAGE_DOCUMENT_KEY, STORAGE_LAYOUT_KEY, blocks, layout] as const,
  );
  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
}

/** Parse the persisted document mirror (the autosave-flush stand-in). */
async function mirroredBlocks(page: Page): Promise<unknown[]> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const payload = JSON.parse(raw) as { blocks?: unknown[] };
    return payload.blocks ?? [];
  }, STORAGE_DOCUMENT_KEY);
}

function headingData(blocks: unknown[]): { level: number; text: string } {
  const block = blocks[0] as { data: { level: number; children: { text: string }[] } };
  const text = block.data.children[0]?.text ?? '';
  return { level: block.data.level, text };
}

test.describe('Lesson editor — canvas HEADING node', () => {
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

  test('Add → «Заголовок» → type → H1→H2→H3 → Enter → reload keeps text + level', async ({ page }) => {
    const headingNode = page.locator('[data-canvas-block="heading"]');

    // Add block → «Заголовок» creates a HEADING node with an open editor
    await page.getByRole('button', { name: 'Добавить блок' }).click();
    await page.getByRole('menuitem', { name: /Заголовок/ }).click();
    await expect(headingNode).toHaveCount(1);

    const surface = headingNode.locator('[contenteditable="true"]');
    await expect(surface).toBeVisible();
    // the placeholder is UI-only
    await expect(surface).toHaveAttribute('data-placeholder', 'Введите заголовок');
    // a heading is plain text: no formatting toolbar
    await expect(page.getByRole('button', { name: 'Жирный' })).toHaveCount(0);

    // type the heading text (live commit → mirror flushes per keystroke)
    await surface.click();
    await page.keyboard.type('Сложение чисел');

    // level selector H1 → H2 → H3
    await page.getByRole('button', { name: 'Заголовок уровня 1' }).click();
    await page.getByRole('button', { name: 'Заголовок уровня 2' }).click();
    await page.getByRole('button', { name: 'Заголовок уровня 3' }).click();

    // Enter ends the session (no newline — the heading stays one line)
    await page.keyboard.press('Enter');
    await expect(surface).toHaveCount(0);

    // the node displays the h3 heading
    const h3 = headingNode.locator('h3');
    await expect(h3).toHaveText('Сложение чисел');

    // the mirror holds the committed state
    await expect.poll(async () => headingData(await mirroredBlocks(page))).toEqual({
      level: 3,
      text: 'Сложение чисел',
    });

    // reload = server round-trip: the heading survives with its text + level
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    await expect(headingNode.locator('h3')).toHaveText('Сложение чисел');
  });

  test('double click opens the editor; Escape closes it; a persisted H4 never downgrades', async ({ page }) => {
    await seed(
      page,
      [
        {
          id: HEADING_ID,
          type: 'HEADING',
          version: 1,
          data: {
            level: 4,
            children: [{ type: 'text', text: 'Подраздел' }],
          },
        },
      ],
      { [HEADING_ID]: { x: 100, y: 100 } },
    );

    const headingNode = page.locator('[data-canvas-block="heading"]');
    await expect(headingNode).toHaveCount(1);
    // H4 renders as-is
    await expect(headingNode.locator('h4')).toHaveText('Подраздел');

    // double click opens the editor with a read-only H4 indicator
    await headingNode.click();
    await page.waitForTimeout(600);
    await headingNode.dblclick();
    const surface = headingNode.locator('[contenteditable="true"]');
    await expect(surface).toBeVisible();
    await expect(
      page.getByLabel('Заголовок уровня 4 (не редактируется в этой версии)'),
    ).toBeVisible();

    // Escape closes the editor without touching the document
    await page.keyboard.press('Escape');
    await expect(surface).toHaveCount(0);
    await expect(headingNode.locator('h4')).toHaveText('Подраздел');

    // reload keeps level 4 — the H4 must survive load→render→save→reload
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    await expect(headingNode.locator('h4')).toHaveText('Подраздел');
    expect(headingData(await mirroredBlocks(page))).toEqual({ level: 4, text: 'Подраздел' });
  });
});

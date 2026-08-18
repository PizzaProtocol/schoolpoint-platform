import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser E2E of the MATH command reference («?» button).
 *
 * Uses the same dev-only harness as the TEXT→MATH spec (e2e/lesson-editor-
 * smoke.html): the document is seeded with a single MATH block and the
 * localStorage mirror stands in for the autosave flush.
 *
 * Scenario: open the MATH editor → «?» → popover with the reference →
 * search filters by «корень» → «Вставить» inserts \sqrt{x} at the caret
 * (after «x+», not at a blind append) → one mirror flush → Escape closes
 * the editor → the node renders the new KaTeX formula.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';

const MATH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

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

test.describe('Lesson editor — MATH command reference («?»)', () => {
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

  test('«?» opens the reference; search filters; insert lands at the caret and flushes once', async ({ page }) => {
    await seed(page, [{ id: MATH_ID, type: 'MATH', version: 1, data: { latex: 'x+' } }], {
      [MATH_ID]: { x: 100, y: 100 },
    });

    const mathNode = page.locator('[data-canvas-block="math"]');
    await expect(mathNode).toHaveCount(1);

    // select → double click opens the dedicated LaTeX editor (human pause
    // between the two gestures, same as the TEXT→MATH spec)
    await mathNode.click();
    await page.waitForTimeout(600);
    await mathNode.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    await expect(input).toBeVisible();
    await input.click();
    await page.keyboard.press('End');

    // «?» opens the reference popover with the Russian header + subtitle
    await page.getByRole('button', { name: 'Справка по командам формул' }).click();
    await expect(page.getByText('Команды для формул')).toBeVisible();
    await expect(page.getByText('Введите команду в поле формулы и получите математическое выражение.')).toBeVisible();

    // search filters by Russian keyword (and hides other entries)
    await page.getByLabel('Поиск команды').fill('корень');
    const insertSqrt = page.getByRole('button', { name: 'Вставить Квадратный корень' });
    await expect(insertSqrt).toBeVisible();
    await expect(page.getByRole('button', { name: 'Вставить Дробь' })).toHaveCount(0);

    // insert at the caret: «x+» + \sqrt{x}, exactly one mirror flush
    await insertSqrt.click();
    await expect(input).toHaveValue('x+\\sqrt{x}');
    await expect.poll(async () => {
      const blocks = await mirroredBlocks(page);
      return (blocks[0] as { data: { latex: string } }).data.latex;
    }).toBe('x+\\sqrt{x}');

    // Escape closes the editor; the node renders the new KaTeX formula
    // (the radical sign of \sqrt is an SVG path, not a glyph — assert the
    // KaTeX structure instead of the "√" character)
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Математическое выражение (LaTeX)')).toHaveCount(0);
    await expect(mathNode.locator('.katex .sqrt')).toHaveCount(1);
  });

  test('insert lands mid-formula when the caret is not at the end', async ({ page }) => {
    await seed(page, [{ id: MATH_ID, type: 'MATH', version: 1, data: { latex: 'x+y' } }], {
      [MATH_ID]: { x: 100, y: 100 },
    });

    const mathNode = page.locator('[data-canvas-block="math"]');
    await mathNode.click();
    await page.waitForTimeout(600);
    await mathNode.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    await expect(input).toBeVisible();
    await input.click();

    // caret between «x» and «+» → «x» + «x^2» + «+y»
    await page.evaluate(() => {
      const el = document.querySelector('textarea[aria-label="Математическое выражение (LaTeX)"]') as HTMLTextAreaElement;
      el.setSelectionRange(1, 1);
    });

    await page.getByRole('button', { name: 'Справка по командам формул' }).click();
    await expect(page.getByText('Команды для формул')).toBeVisible();
    await page.getByRole('button', { name: 'Вставить Степень', exact: true }).click();

    await expect(input).toHaveValue('xx^2+y');
  });
});

import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser E2E of the MATH inline autocomplete + the edit-mode
 * regression: typing a backslash is ordinary input and must NEVER end the
 * canvas editing session.
 *
 * Uses the same dev-only harness as the reference spec (e2e/lesson-editor-
 * smoke.html): the document is seeded with a single MATH block and the
 * localStorage mirror stands in for the autosave flush.
 *
 * The regression is browser-only: the autocomplete popup is Modal-based and
 * used to steal focus on open (FocusTrap), blurring the LaTeX textarea,
 * which ended the session via onBlur. jsdom does not move focus the way a
 * real browser does, so this is precisely the "tests PASS, browser FAIL"
 * class of bug — the gate is this spec, not the unit suite.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';

const MATH_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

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

test.describe('Lesson editor — MATH inline autocomplete', () => {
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

  test('typing "\\" keeps the editor open; "\\sq" opens the autocomplete; Enter commits', async ({ page }) => {
    await seed(page, [{ id: MATH_ID, type: 'MATH', version: 1, data: { latex: '' } }], {
      [MATH_ID]: { x: 100, y: 100 },
    });

    const mathNode = page.locator('[data-canvas-block="math"]');
    await expect(mathNode).toHaveCount(1);

    // select → double click opens the dedicated LaTeX editor (human pause
    // between the two gestures, same as the reference spec)
    await mathNode.click();
    await page.waitForTimeout(600);
    await mathNode.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    await expect(input).toBeVisible();
    await input.click();

    // CRITICAL REGRESSION: a backslash is ordinary input. Edit mode must
    // stay active — the input keeps the "\", keeps focus, keeps the session.
    await input.type('\\');
    await expect(input).toHaveValue('\\');
    await expect(input).toBeFocused();
    await expect(mathNode.locator('textarea:not([aria-hidden])')).toBeVisible();

    // \sq opens the inline autocomplete with the sqrt suggestions
    await input.type('sq');
    await expect(input).toHaveValue('\\sq');
    const listbox = page.getByRole('listbox', { name: 'Команды формул' });
    await expect(listbox).toBeVisible();
    // The TeX appears both in the option's <code> box and its KaTeX
    // <annotation> — match the option by its accessible name instead.
    await expect(page.getByRole('option', { name: '\\sqrt{x} Квадратный корень' })).toBeVisible();
    await expect(page.getByText('\\alpha')).toHaveCount(0);

    // Enter commits the first suggestion → \sqrt{} with the caret in braces;
    // the editor stays open and the popup closes.
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('\\sqrt{}');
    await expect(input).toBeFocused();
    await expect(listbox).toHaveCount(0);

    // The completed command must not reopen the popup while typing inside it.
    await input.type('x^2+1');
    await expect(input).toHaveValue('\\sqrt{x^2+1}');
    await expect(listbox).toHaveCount(0);

    // Escape first closes an open popup, a second Escape closes the editor.
    // The trailing "\" stays as ordinary input and must be removed before
    // leaving the editor, otherwise the formula would be invalid LaTeX.
    await input.type('\\');
    await expect(page.getByRole('listbox', { name: 'Команды формул' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox', { name: 'Команды формул' })).toHaveCount(0);
    await expect(input).toBeVisible();
    await input.press('Backspace');
    await page.keyboard.press('Escape');
    await expect(input).toHaveCount(0);
    // The radical sign of \sqrt is an SVG path in KaTeX, not a glyph.
    await expect(mathNode.locator('.katex .sqrt')).toHaveCount(1);
  });

  test('ordinary symbols and caret arrows never end the editing session', async ({ page }) => {
    await seed(page, [{ id: MATH_ID, type: 'MATH', version: 1, data: { latex: '' } }], {
      [MATH_ID]: { x: 100, y: 100 },
    });

    const mathNode = page.locator('[data-canvas-block="math"]');
    await mathNode.click();
    await page.waitForTimeout(600);
    await mathNode.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    await expect(input).toBeVisible();
    await input.click();

    await input.type('x^2+=_');
    await expect(input).toHaveValue('x^2+=_');
    await expect(input).toBeFocused();

    // Arrow keys move the caret (canvas must not take them over): two
    // ArrowLeft from the end land before «+», so «y» goes between «+» and «=»
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await input.type('y');
    await expect(input).toHaveValue('x^2+y=_');
    await expect(input).toBeFocused();
  });
});

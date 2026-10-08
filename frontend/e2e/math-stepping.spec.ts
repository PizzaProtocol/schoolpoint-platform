import { test, expect } from '@playwright/test';

/**
 * Real-browser click-through for repeated `=` stepping (dev-only harness
 * `e2e/math-stepping.html` mounting the REAL MathBlockEditor — the same
 * shared `useMathStepEvaluation` transition QuestionComposer uses).
 *
 * Scenario (from the bug report):
 *   `10/2 + 10/2` → `=` → `(10+10)/2` → `=` → `20/2` → `=` → `10`
 *   → extra `=` stays on `10`; deleting `=` hides the result.
 */

const HARNESS = 'http://localhost:3000/e2e/math-stepping.html';

test.describe('Math stepping — repeated = in a real browser', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));
    await page.goto(HARNESS);
    await expect(
      page.getByLabel('Математическое выражение (LaTeX)'),
    ).toBeVisible({ timeout: 20000 });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  test('10/2 + 10/2 walks (10+10)/2 → 20/2 → 10 and holds the final step', async ({ page }) => {
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    const result = page.getByTestId('math-result');

    await input.pressSequentially('10/2+10/2', { delay: 10 });
    await expect(result).toHaveCount(0);

    await input.press('=');
    await expect(result).toBeVisible();
    await expect(result).toContainText('10+10');

    await input.press('=');
    await expect(result).toContainText('20');
    await expect(result).not.toContainText('10+10');

    await input.press('=');
    await expect(result).toContainText('10');
    await expect(page.getByText(/Шаг/)).toHaveCount(0);

    // Fourth `=`: safe no-op, stays on the final step.
    await input.press('=');
    await expect(result).toContainText('10');
    await expect(result).toBeVisible();
  });

  test('deleting = hides the result', async ({ page }) => {
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    const result = page.getByTestId('math-result');

    await input.pressSequentially('10/2+10/2=', { delay: 10 });
    await expect(result).toBeVisible();

    await input.press('Backspace');
    await expect(result).toHaveCount(0);
  });
});

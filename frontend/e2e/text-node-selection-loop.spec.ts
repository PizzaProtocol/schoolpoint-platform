import { test, expect } from '@playwright/test';

/**
 * Regression: clicking a TEXT node must not trip "Maximum update depth
 * exceeded" in <StoreUpdater>.
 *
 * Root cause (fixed in CanvasViewport): the RF SelectionListener can report
 * the pre-adopt internal selection while our projection is in flight; the
 * report was written back into the editor store, re-armed the projection,
 * and the store → prop → adopt → stale report → store cascade exceeded
 * React's nested-update limit and unmounted the canvas. Minimal trigger:
 * two (overlapping) TEXT blocks, then a click on the first one — mousedown
 * selects one node while the click focuses, which used to diverge.
 *
 * Runs against the dev-only harness (e2e/lesson-editor-smoke.html) with the
 * real React Flow surface, like lesson-editor-smoke.spec.ts.
 */
test.describe('Lesson editor — selection sync never loops (TEXT click)', () => {
  test('two TEXT blocks, click the first: canvas survives, selection follows the click', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      const text = msg.text();
      // Harness has no favicon/asset routes — resource 404s are noise.
      if (msg.type() === 'error' && !text.includes('Failed to load resource')) {
        errors.push(`console: ${text.slice(0, 300)}`);
      }
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${String(err).slice(0, 300)}`));

    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });

    for (let i = 0; i < 2; i += 1) {
      await page.getByRole('button', { name: /Добавить/ }).click();
      await page.getByRole('menuitem', { name: /Текст/ }).click();
      await expect(page.locator('[data-canvas-block="text"]').last()).toBeVisible({ timeout: 10000 });
      await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
      await page.keyboard.press('Escape');
    }
    await expect(page.locator('[data-canvas-block="text"]')).toHaveCount(2);

    await page.locator('[data-canvas-block="text"]').first().click({ timeout: 10000 });
    await page.waitForTimeout(1500);

    // The canvas (and the whole editor surface) survives the click.
    await expect(page.locator('[data-canvas-block="text"]')).toHaveCount(2);
    await expect(page.locator('.react-flow__node')).toHaveCount(2);
    // The click selects AND edits the clicked node.
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    const selected = await page.locator('.react-flow__node.selected').count();
    expect(selected).toBe(1);

    const maxDepth = errors.filter((e) => e.includes('Maximum update depth'));
    expect(maxDepth, 'Maximum update depth exceeded must not fire').toEqual([]);
    expect(errors, 'no console/page errors').toEqual([]);
  });
});

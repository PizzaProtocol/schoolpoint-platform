import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser regression for the textColor persistence bug:
 * "color visible while selected but disappears after selection removal".
 *
 * Scenario (the exact user complaint):
 *   type «Привет мир» → select «мир» → apply #FF0000 →
 *   the text turns red → remove the selection → the text MUST stay red →
 *   blur / re-render / reload must keep the mark.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';

test.describe('Lesson editor — textColor persistence (no selection removal loss)', () => {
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

  async function addTextBlock(page: Page): Promise<ReturnType<Page['locator']>> {
    await page.getByRole('button', { name: /Добавить/ }).click();
    await page.getByRole('menuitem', { name: /Текст/ }).click();
    const node = page.locator('[data-canvas-block="text"]');
    await expect(node).toBeVisible();
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    return node;
  }

  /** Computed color of the text run containing `marker` (or null if not found). */
  async function runColor(page: Page, marker: string): Promise<string | null> {
    return page.evaluate((marker) => {
      const editor = document.querySelector('[contenteditable="true"]');
      if (!editor) return null;
      const visit = (node: Node): Text | null => {
        if (node.nodeType === Node.TEXT_NODE && (node as Text).data.includes(marker)) return node as Text;
        for (const child of Array.from(node.childNodes)) {
          const found = visit(child);
          if (found) return found;
        }
        return null;
      };
      const text = visit(editor);
      if (!text) return null;
      let el: HTMLElement | null = text.parentElement;
      while (el != null && el !== editor) {
        const color = getComputedStyle(el).color;
        if (color !== 'rgb(0, 0, 0)' && color !== '') return color;
        el = el.parentElement;
      }
      return getComputedStyle(el ?? (null as unknown as HTMLElement)).color ?? null;
    }, marker);
  }

  test('textColor mark survives selection removal, blur and reload', async ({ page }) => {
    await addTextBlock(page);
    await page.keyboard.type('Привет мир', { delay: 15 });

    const editable = page.locator('[contenteditable="true"]');
    // Select «мир» inside the editor.
    await editable.evaluate(() => {
      const el = document.querySelector('[contenteditable="true"]')!;
      const visit = (node: Node): Text | null => {
        if (node.nodeType === Node.TEXT_NODE && (node as Text).data.includes('мир')) return node as Text;
        for (const child of Array.from(node.childNodes)) {
          const found = visit(child);
          if (found) return found;
        }
        return null;
      };
      const text = visit(el)!;
      const range = document.createRange();
      range.setStart(text, text.data.indexOf('мир'));
      range.setEnd(text, text.data.indexOf('мир') + 'мир'.length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });

    // Apply red via the real picker.
    await page.getByRole('button', { name: 'Цвет текста' }).click();
    await page.getByRole('button', { name: 'Цвет #FF0000' }).click();

    // While selected, the run must already be red.
    await expect
      .poll(() => runColor(page, 'мир'))
      .toBe('rgb(255, 0, 0)');

    // Remove the selection (no blur — the exact "click to deselect" scenario).
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
    await expect
      .poll(() => runColor(page, 'мир'))
      .toBe('rgb(255, 0, 0)');

    // The committed AST carries the mark (the local mirror of the autosave flush).
    await expect
      .poll(async () =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          if (!raw) return null;
          const payload = JSON.parse(raw) as {
            blocks?: { data?: { children?: { children?: { text?: string; marks?: unknown[] }[] }[] } }[];
          };
          return payload.blocks?.[0]?.data?.children?.[0]?.children?.find((c) => c.text === 'мир')?.marks ?? null;
        }, STORAGE_DOCUMENT_KEY),
      )
      .toEqual([{ type: 'textColor', color: '#FF0000' }]);

    // Blur (click on the canvas pane) — the color must stay in the DOM.
    await page.mouse.click(400, 30); // canvas toolbar area, outside the node
    await expect
      .poll(() => runColor(page, 'мир'))
      .toBe('rgb(255, 0, 0)');

    // Reload: the static preview must render the run red from the restored AST.
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    const staticColor = await page.evaluate(() => {
      const node = document.querySelector('[data-canvas-block="text"]');
      if (!node) return null;
      const visit = (el: Element): HTMLElement | null => {
        if (el.textContent === 'мир') return el as HTMLElement;
        for (const child of Array.from(el.children)) {
          const found = visit(child);
          if (found) return found;
        }
        return null;
      };
      const run = visit(node);
      return run == null ? null : getComputedStyle(run).color;
    });
    expect(staticColor).toBe('rgb(255, 0, 0)');
  });
});
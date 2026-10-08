import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3001';

for (const vpWidth of [1536, 1200, 900, 700]) {
  test(`Dialog layout at ${vpWidth}px`, async ({ page }) => {
    await page.setViewportSize({ width: vpWidth, height: 900 });

    await page.goto(`${BASE}/login`);
    await page.waitForLoadState('networkidle');
    await page.locator('input').first().fill('admin@schoolpoint.local');
    await page.locator('input[type="password"]').first().fill('Qwerty123123!');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle');

    await page.goto(`${BASE}/content/exercises/18/edit`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Open dialog
    const addBtn = page.getByText('Добавить вопрос');
    if (await addBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await addBtn.click();
      await page.waitForTimeout(1500);
    }

    const dialog = page.locator('.MuiDialog-root');
    if (!await dialog.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log(`[${vpWidth}] No dialog`);
      return;
    }

    // Measure columns
    const layout = await page.evaluate(() => {
      const vw = window.innerWidth;
      const content = document.querySelector('.MuiDialog-root .MuiDialogContent-root');
      if (!content) return null;

      const children = Array.from(content.children);
      const cols = children.map((child) => {
        if (child instanceof HTMLElement) {
          const rect = child.getBoundingClientRect();
          const cs = window.getComputedStyle(child);
          return {
            rectLeft: Math.round(rect.left),
            rectRight: Math.round(rect.right),
            rectWidth: Math.round(rect.width),
            flex: cs.flex,
            flexShrink: cs.flexShrink,
            minWidth: cs.minWidth,
            maxWidth: cs.maxWidth,
            overflow: cs.overflow,
          };
        }
        return null;
      }).filter(Boolean);

      // Check for any element in dialog exceeding viewport
      const exceeding: Array<{tag: string; rectRight: number; path: string}> = [];
      const all = document.querySelectorAll('.MuiDialog-root *');
      for (const el of all) {
        if (el instanceof HTMLElement) {
          const rect = el.getBoundingClientRect();
          if (rect.right > vw + 1) {
            const pathParts: string[] = [];
            let cur: Element | null = el;
            while (cur && cur !== document.body) {
              pathParts.unshift(cur.tagName);
              cur = cur.parentElement;
            }
            exceeding.push({
              tag: el.tagName,
              rectRight: Math.round(rect.right),
              path: pathParts.join(' > '),
            });
          }
        }
      }

      return {
        viewportWidth: vw,
        columns: cols,
        exceedingCount: exceeding.length,
        exceeding: exceeding.slice(0, 5),
      };
    });

    console.log(`[${vpWidth}px] Layout:`, JSON.stringify(layout, null, 2));

    await page.screenshot({ path: `e2e/layout-${vpWidth}px.png`, fullPage: true });

    // Check that right column doesn't exceed viewport
    if (layout && layout.columns.length >= 2) {
      const rightCol = layout.columns[1] as {rectRight: number};
      expect(rightCol.rectRight, `Right column rect.right should be <= viewport at ${vpWidth}px`).toBeLessThanOrEqual(vpWidth);
    }
  });
}

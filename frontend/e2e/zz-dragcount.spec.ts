import { test, expect } from '@playwright/test';
test('count blocks during drag', async ({ page }) => {
  page.on('console', (msg) => { if (msg.text().startsWith('[obs]')) console.log(msg.text()); });
  await page.goto('/e2e/lesson-editor-smoke.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: /Добавить/ }).click();
  await page.getByRole('menuitem', { name: /Текст/ }).click();
  const node = page.locator('[data-canvas-block="text"]');
  await expect(node).toBeVisible();
  await page.keyboard.type('Long text content for the resize regression check', { delay: 5 });
  await page.keyboard.press('Escape');

  const handle = page.locator('.text-node-resize-handle').first();
  await expect(handle).toBeVisible({ timeout: 5000 });
  const hb = await handle.boundingBox();
  if (!hb) throw new Error('no handle');
  console.log(`[obs] handle start: ${JSON.stringify(hb)}`);
  await page.evaluate(() => {
    const seen = new Set<string>();
    const mo = new MutationObserver((records) => {
      const created = new Set<string>();
      for (const r of records) {
        for (const n of Array.from(r.addedNodes)) {
          if (n instanceof HTMLElement && n.hasAttribute('data-block-id')) {
            const id = n.getAttribute('data-block-id')!;
            if (!seen.has(id)) { seen.add(id); created.add(id); }
          }
        }
      }
      if (created.size) console.log(`[obs] new block(s): ${[...created].join(',')}`);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  });
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 1400, hb.y + hb.height / 2 + 400, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const layout = await page.evaluate(() => localStorage.getItem('sp.lesson-editor.layout.v1.424242'));
  console.log(`[obs] layout after drag: ${layout}`);
  const dom = await page.evaluate(() => document.querySelectorAll('[data-canvas-block]').length);
  console.log(`[obs] dom blocks: ${dom}`);
  expect(true).toBe(true);
});

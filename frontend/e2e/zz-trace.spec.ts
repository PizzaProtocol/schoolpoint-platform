import { test, expect } from '@playwright/test';
test('full trace', async ({ page }) => {
  page.on('console', (msg) => { if (msg.text().startsWith('[tr]')) console.log(msg.text()); });
  await page.goto('/e2e/lesson-editor-smoke.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => {
    const log = (m: string) => console.log('[tr] ' + m);
    document.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      log(`click target=${t.tagName}.${t.className?.toString().slice(0, 40)} aria=${t.getAttribute('aria-label') ?? '-'}`);
    }, true);
    document.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement;
      log(`pd ${e.clientX},${e.clientY} target=${t.className?.toString().slice(0, 50)}`);
    }, true);
    document.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement;
      log(`key ${e.key} inCE=${t.isContentEditable} target=${t.tagName}`);
    }, true);
    const mo = new MutationObserver((recs) => {
      for (const r of recs) for (const n of Array.from(r.addedNodes)) {
        if (n instanceof HTMLElement && (n.closest?.('[role="menuitem"]') != null || n.getAttribute?.('role') === 'menuitem')) {
          log(`mut menuitem added: ${(n as HTMLElement).textContent?.slice(0, 30)}`);
        }
        if (n instanceof HTMLElement && n.hasAttribute('data-block-id')) log('mut block added');
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  });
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
  console.log(`[tr] handle ${JSON.stringify(hb)}`);
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 1400, hb.y + hb.height / 2 + 400, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const layout = await page.evaluate(() => localStorage.getItem('sp.lesson-editor.layout.v1.424242'));
  console.log(`[tr] layout: ${layout}`);
  expect(true).toBe(true);
});

import { test, expect } from '@playwright/test';

test('instrument second resize drag', async ({ page }) => {
  page.on('console', (msg) => { if (msg.text().startsWith('[dbg]')) console.log(msg.text()); });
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

  // instrument AFTER first load: attach listeners to the CURRENT handle element
  await page.evaluate(() => {
    const h = document.querySelector('.text-node-resize-handle') as HTMLElement | null;
    if (!h) return;
    const mk = (ev: string) => (e: Event) => console.log(`[dbg] handle:${ev} target=${(e.target as HTMLElement)?.className ?? '-'} x=${(e as PointerEvent).clientX} y=${(e as PointerEvent).clientY}`);
    for (const ev of ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'pointerup', 'mouseup']) {
      h.addEventListener(ev, mk(ev), true);
    }
    const pane = document.querySelector('.react-flow__pane') as HTMLElement | null;
    const mkp = (ev: string) => (e: Event) => console.log(`[dbg] pane:${ev} target=${(e.target as HTMLElement)?.className ?? '-'} x=${(e as PointerEvent).clientX} y=${(e as PointerEvent).clientY}`);
    for (const ev of ['pointerdown', 'mousedown']) {
      pane?.addEventListener(ev, mkp(ev), true);
    }
    // watch for handle identity changes
    let last = h;
    const iv = setInterval(() => {
      const cur = document.querySelector('.text-node-resize-handle') as HTMLElement | null;
      if (cur !== last) { console.log(`[dbg] handle-identity-changed ${last.className} -> ${cur?.className ?? 'gone'}`); last = cur as HTMLElement; }
    }, 150);
    (window as unknown as { __iv?: number }).__iv = iv as unknown as number;
  });

  // drag 1
  let hb = await handle.boundingBox();
  await page.mouse.move((hb?.x ?? 0) + 7, (hb?.y ?? 0) + 7);
  await page.mouse.down();
  await page.mouse.move((hb?.x ?? 0) + 1407, (hb?.y ?? 0) + 407, { steps: 25 });
  await page.mouse.up();
  await page.waitForTimeout(600);

  // instrument the CURRENT handle (may be new element)
  await page.evaluate(() => {
    const h = document.querySelector('.text-node-resize-handle') as HTMLElement | null;
    if (!h) return;
    const mk = (ev: string) => (e: Event) => console.log(`[dbg2] handle:${ev} target=${(e.target as HTMLElement)?.className ?? '-'} x=${(e as PointerEvent).clientX} y=${(e as PointerEvent).clientY}`);
    for (const ev of ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'pointerup', 'mouseup']) {
      h.addEventListener(ev, mk(ev), true);
    }
  });

  const layout1 = await page.evaluate(() => localStorage.getItem('sp.lesson-editor.layout.v1.424242'));
  console.log('[dbg] layout after drag1:', layout1);

  // drag 2
  await page.waitForTimeout(400);
  const hb2 = await handle.boundingBox();
  console.log('[dbg] handle2 box:', JSON.stringify(hb2));
  await page.mouse.move((hb2?.x ?? 0) + 7, (hb2?.y ?? 0) + 7);
  await page.mouse.down();
  await page.mouse.move((hb2?.x ?? 0) + 307, (hb2?.y ?? 0) + 157, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const layout2 = await page.evaluate(() => localStorage.getItem('sp.lesson-editor.layout.v1.424242'));
  console.log('[dbg] layout after drag2:', layout2);
  expect(true).toBe(true);
});

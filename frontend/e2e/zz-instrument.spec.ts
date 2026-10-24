import { test } from '@playwright/test';
test.setTimeout(240000);
const MP3 = '/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo/frontend/public/probe-tmp/probe-tone.mp3';
test('instrumented audio creation', async ({ page }) => {
  const diags: string[] = [];
  page.on('console', (m) => {
    if (m.text().includes('[AUDIO-POSITION-DIAG]')) diags.push(m.text());
    if (m.type() === 'error') diags.push('[console-error] ' + m.text().slice(0, 150));
  });
  const lessonId = Number(process.env.SP_LESSON_ID);
  await page.goto('http://localhost:3000/login');
  await page.locator('input[name="identifier"]').fill('content_manager');
  await page.locator('input[name="password"]').fill('Test1234!');
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 });
  await page.goto(`http://localhost:3000/content/topics/307/lessons/${lessonId}/edit`);
  await page.waitForTimeout(6000);
  const snap = async (tag: string) => {
    const d = await page.evaluate((id) => {
      const pane = document.querySelector('.react-flow');
      const node = document.querySelector('[data-canvas-block="audio"]');
      const wrapper = node?.closest('.react-flow__node') as HTMLElement | null;
      const pb = pane?.getBoundingClientRect(); const nb = node?.getBoundingClientRect();
      return {
        vp: (document.querySelector('.react-flow__viewport') as HTMLElement)?.style.transform,
        pane: pb ? { l: pb.left, t: pb.top, w: pb.width, h: pb.height } : null,
        node: nb ? { l: nb.left, t: nb.top, w: nb.width, h: nb.height } : null,
        delta: nb && pb ? { left: +(nb.x - pb.x).toFixed(1), top: +(nb.y - pb.y).toFixed(1) } : null,
        nodePos: wrapper?.style.transform ?? null,
        nodeOrigin: getComputedStyle(document.querySelector('.react-flow__nodes') as Element)?.transform ?? null,
        layout: localStorage.getItem(`sp.lesson-editor.layout.v1.${id}`),
      };
    }, lessonId);
    console.log(`[snap:${tag}] ` + JSON.stringify(d));
  };
  await snap('before-create');
  await page.getByRole('button', { name: /Добавить/ }).first().click();
  await page.waitForTimeout(800);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null),
    page.getByRole('menuitem', { name: /Аудио/ }).click(),
  ]);
  await page.waitForTimeout(2500);
  await snap('after-create-shell');
  await chooser!.setFiles(MP3);
  await page.waitForFunction(() => /0:00 \/ 0:0[1-9]/.test(document.body.innerText), null, { timeout: 30000 });
  await page.waitForTimeout(3000);
  await snap('after-upload-ready');
  await page.screenshot({ path: '/tmp/instrumented-audio.png' });
  console.log('[diags] ' + JSON.stringify(diags, null, 1).slice(0, 3000));
});

import { expect, test, type Page } from '@playwright/test';

const BASE = 'http://localhost:3000';
const API = 'http://localhost:8080';
const CREDS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' };

test('audio geometry probe (temporary)', async ({ page }) => {
  const resp = await page.request.post(`${API}/api/v1/identity/login`, {
    data: CREDS,
    headers: { 'Content-Type': 'application/json' },
  });
  const data = (await resp.json()) as { accessToken: string; user: unknown };
  await page.goto(`${BASE}/login`);
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
      localStorage.setItem('sp.audio-player.density.v1', 'compact');
    },
    { token: data.accessToken, user: data.user },
  );
  await page.goto(`${BASE}/content/topics/752/lessons/719/edit`, { waitUntil: 'domcontentloaded' });
  const audioNode = page.locator('[data-canvas-block="audio"]');
  await expect(audioNode).toBeVisible({ timeout: 30000 });
  await expect(audioNode.getByRole('button', { name: 'Воспроизвести', exact: true })).toBeEnabled({ timeout: 30000 });
  const info = await audioNode.evaluate((node) => {
    const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
    const nr = node.getBoundingClientRect();
    out.__node = { x: nr.x, y: nr.y, w: nr.width, h: nr.height };
    node.querySelectorAll('button, [role="slider"], .MuiSlider-thumb, .MuiSlider-root').forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const key = `${el.getAttribute('aria-label') ?? el.className.toString().slice(0, 40)}`;
      out[key] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    });
    return out;
  });
  console.log(JSON.stringify(info, null, 1));

  // Click mute, then report what sits at the unmute button's center.
  await audioNode.getByRole('button', { name: 'Выключить звук', exact: true }).click();
  await page.waitForTimeout(500);
  const after = await audioNode.evaluate((node) => {
    const thumb = node.querySelector('.MuiSlider-root .MuiSlider-thumb') as HTMLElement;
    const cs = getComputedStyle(thumb, '::after');
    return { top: cs.top, left: cs.left, right: cs.right, bottom: cs.bottom, content: cs.content };
  });
  console.log(JSON.stringify({ after }, null, 1));
  const hit = await audioNode.evaluate((node) => {
    const all = Array.from(node.querySelectorAll('[aria-label="Громкость"]')).map((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      return `${el.tagName}.${((el as HTMLElement).className?.toString() ?? '').split(' ')[0]}@${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)}`;
    });
    return { all };
  });
  console.log(JSON.stringify(hit, null, 1));
});

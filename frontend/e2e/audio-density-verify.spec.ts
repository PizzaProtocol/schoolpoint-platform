import { expect, test, type Page } from '@playwright/test';

const BASE = 'http://localhost:3000';
const API = 'http://localhost:8080';
const CREDS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' };
const EDIT_URL = `${BASE}/content/topics/752/lessons/719/edit`;
const HERE = '/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo/frontend/e2e';

async function loginViaApi(page: Page): Promise<string> {
  const resp = await page.request.post(`${API}/api/v1/identity/login`, {
    data: CREDS,
    headers: { 'Content-Type': 'application/json' },
  });
  expect(resp.ok(), `login failed ${await resp.text()}`).toBeTruthy();
  const data = (await resp.json()) as { accessToken: string; user: unknown };
  await page.goto(`${BASE}/login`);
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
      localStorage.removeItem('sp.audio-player.density.v1');
    },
    { token: data.accessToken, user: data.user },
  );
  return data.accessToken;
}

function toSeconds(label: string): number {
  const parts = label.trim().split(':').map(Number);
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  throw new Error(`unparseable: ${label}`);
}

test('audio density verify on the real Lesson Editor page', async ({ page }) => {
  test.setTimeout(240000);
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  const documentPuts: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'PUT' && req.url().includes('/document')) documentPuts.push(req.url());
  });

  await loginViaApi(page);
  const tokenForApi = await page.evaluate(() => localStorage.getItem('sp.auth.access-token.v1') as string);
  await page.goto(EDIT_URL, { waitUntil: 'domcontentloaded' });
  const audioNode = page.locator('[data-canvas-block="audio"]');
  await expect(audioNode).toBeVisible({ timeout: 30000 });
  const play = audioNode.getByRole('button', { name: 'Воспроизвести', exact: true });
  await expect(play).toBeEnabled({ timeout: 30000 });

  const nodeBoxBefore = await audioNode.boundingBox();
  await audioNode.screenshot({ path: `${HERE}/audio-density-regular.png` });

  // Regular → compact.
  const toCompact = audioNode.getByRole('button', { name: /Компактный вид|Compact view/ });
  await expect(toCompact).toHaveAttribute('aria-pressed', 'false');
  await toCompact.click();
  const toRegular = audioNode.getByRole('button', { name: /Обычный вид|Regular view/ });
  await expect(toRegular).toHaveAttribute('aria-pressed', 'true');

  // Single-row proof: vertical centers of all primary controls in one band.
  const centers: number[] = [];
  for (const btn of [
    toRegular,
    audioNode.getByRole('button', { name: 'Назад на 10 секунд', exact: true }),
    audioNode.getByRole('button', { name: 'Вперёд на 10 секунд', exact: true }),
    audioNode.getByRole('button', { name: 'Воспроизвести', exact: true }),
    audioNode.getByRole('button', { name: 'Скорость воспроизведения', exact: true }),
    audioNode.getByRole('button', { name: 'Выключить звук', exact: true }),
    audioNode.getByRole('button', { name: 'Действия с аудио', exact: true }),
  ]) {
    const box = await btn.boundingBox();
    expect(box, 'control must be visible').toBeTruthy();
    centers.push(box!.y + box!.height / 2);
  }
  const sliderBox = await audioNode.getByRole('slider', { name: 'Позиция в аудио', exact: true }).boundingBox();
  centers.push(sliderBox!.y + sliderBox!.height / 2);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(44);
  await audioNode.screenshot({ path: `${HERE}/audio-density-compact.png` });

  // Play during toggles: no restart, time advances, no remount saves.
  const putsBefore = documentPuts.length;
  await play.click();
  await expect(audioNode.getByRole('button', { name: 'Пауза', exact: true })).toBeVisible({ timeout: 15000 });
  const t1 = toSeconds(
    ((await audioNode.getByRole('slider', { name: 'Позиция в аудио', exact: true }).getAttribute('aria-valuetext'))!.split('/')[0]!.trim()),
  );
  await toRegular.click();
  await audioNode.getByRole('button', { name: /Компактный вид|Compact view/ }).click();
  await expect(audioNode.getByRole('button', { name: 'Пауза', exact: true })).toBeVisible();
  await page.waitForTimeout(1500);
  const t2 = toSeconds(
    ((await audioNode.getByRole('slider', { name: 'Позиция в аудио', exact: true }).getAttribute('aria-valuetext'))!.split('/')[0]!.trim()),
  );
  expect(t2).toBeGreaterThanOrEqual(t1);
  expect(documentPuts.length, 'density toggle must not save the document').toBe(putsBefore);
  await audioNode.getByRole('button', { name: 'Пауза', exact: true }).click();

  // Seek, rate, mute, ⋮ menu in compact mode.
  const pos = async (): Promise<number> =>
    toSeconds(
      ((await audioNode.getByRole('slider', { name: 'Позиция в аудио', exact: true }).getAttribute('aria-valuetext'))!.split('/')[0]!.trim()),
    );
  // Reset to zero first (3 s fixture), then +1 s steps forward deterministically.
  await audioNode.getByRole('slider', { name: 'Позиция в аудио', exact: true }).click();
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  const start = await pos();
  expect(start).toBe(0);
  await audioNode.getByRole('button', { name: 'Вперёд на 1 секунду', exact: true }).click();
  await page.waitForTimeout(400);
  expect(await pos()).toBe(start + 1);
  await audioNode.getByRole('button', { name: 'Скорость воспроизведения', exact: true }).click();
  await page.getByRole('menuitem', { name: '1.5×' }).click();
  await expect(audioNode.getByRole('button', { name: 'Скорость воспроизведения', exact: true })).toContainText('1.5×');
  await audioNode.getByRole('button', { name: 'Выключить звук', exact: true }).click();
  await expect(audioNode.getByRole('button', { name: 'Включить звук', exact: true })).toBeVisible();
  // Let the slider thumb transition settle before clicking back.
  await page.waitForTimeout(400);
  await audioNode.getByRole('button', { name: 'Включить звук', exact: true }).click();
  // Compact volume slider stays fully usable with the thumb out of
  // hit-testing: rail click sets the volume (MUI root owns the gesture).
  // NOTE: `[aria-label]`/role=slider resolve to MUI's hidden input, not the
  // rail — target the visible root explicitly.
  const volSlider = audioNode.locator('span.MuiSlider-root').nth(1);
  const volInput = audioNode.getByRole('slider', { name: 'Громкость', exact: true });
  const volBox = await volSlider.boundingBox();
  await page.mouse.click(volBox!.x + volBox!.width * 0.25, volBox!.y + volBox!.height / 2);
  await page.waitForTimeout(300);
  expect(Number(await volInput.getAttribute('aria-valuenow'))).toBeLessThan(100);
  await audioNode.getByRole('button', { name: 'Действия с аудио', exact: true }).click();
  for (const item of ['Заменить файл', 'Закрепить аудио', 'Удалить аудио']) {
    await expect(page.getByRole('menuitem', { name: item })).toBeVisible();
  }
  await page.keyboard.press('Escape');

  // Toggle clicks never moved the canvas node (x/y/width identical; the
  // compact card is shorter — that is the point of the mode).
  const nodeBoxAfter = await audioNode.boundingBox();
  expect({ x: nodeBoxAfter!.x, y: nodeBoxAfter!.y, width: nodeBoxAfter!.width }).toEqual({
    x: nodeBoxBefore!.x,
    y: nodeBoxBefore!.y,
    width: nodeBoxBefore!.width,
  });
  expect(nodeBoxAfter!.height).toBeLessThan(nodeBoxBefore!.height);

  // Reload: lesson persists, density persists (compact).
  await page.reload({ waitUntil: 'domcontentloaded' });
  const audioNode2 = page.locator('[data-canvas-block="audio"]');
  await expect(audioNode2).toBeVisible({ timeout: 30000 });
  await expect(audioNode2.getByRole('button', { name: /Обычный вид|Regular view/ })).toBeVisible();
  await expect(audioNode2.getByRole('button', { name: 'Воспроизвести', exact: true }).first()).toBeEnabled({ timeout: 30000 });

  // Narrow-width resize drag REMOVED (explicit user decision: the detached
  // AUDIO node is move-only — no resize lines or corner handle exist
  // anymore). The compact card keeps its content-driven width; the pairwise
  // no-overlap / no-overflow assertions below run at the natural width.
  // No control may overlap another (pairwise box intersection), and the
  // node must not gain real horizontal overflow. Tolerance +8 px covers the
  // MUI slider thumb's by-design overhang at 0/100 (also present in regular
  // mode) — visual affordance, not an overlap or clipping.
  const boxes = await audioNode2.evaluate((node) => {
    // Visible geometry: real buttons + slider rails (MUI's hidden range
    // inputs are excluded — they sit on the thumbs by design).
    const els = Array.from(node.querySelectorAll('button, .MuiSlider-root'));
    return els.map((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
  });
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const intersects = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      expect(intersects, `controls ${i}/${j} must not overlap`).toBe(false);
    }
  }
  const overflow = await audioNode2.evaluate((el) => ({
    scrollW: el.scrollWidth,
    clientW: el.clientWidth,
  }));
  expect(overflow.scrollW).toBeLessThanOrEqual(overflow.clientW + 8);
  await audioNode2.screenshot({ path: `${HERE}/audio-density-compact-narrow.png` });

  // Dark theme + purple accent via the real preferences API, then prove the
  // player follows the theme accent end to end in the browser.
  const prefsResp = await page.request.get(`${API}/api/v1/profile/preferences`, {
    headers: { Authorization: `Bearer ${tokenForApi}`, 'X-School-Id': '1' },
  });
  expect(prefsResp.ok()).toBeTruthy();
  const prefs = (await prefsResp.json()) as Record<string, unknown>;
  const putResp = await page.request.put(`${API}/api/v1/profile/preferences`, {
    headers: { Authorization: `Bearer ${tokenForApi}`, 'X-School-Id': '1', 'Content-Type': 'application/json' },
    data: { ...prefs, theme: 'DARK', accentColor: 'PURPLE' },
  });
  expect(putResp.ok(), await putResp.text()).toBeTruthy();
  await page.reload({ waitUntil: 'domcontentloaded' });
  const audioNode3 = page.locator('[data-canvas-block="audio"]');
  await expect(audioNode3).toBeVisible({ timeout: 30000 });
  const playBg = await audioNode3
    .getByRole('button', { name: 'Воспроизвести', exact: true })
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(playBg).toBe('rgb(139, 92, 246)');
  await audioNode3.screenshot({ path: `${HERE}/audio-density-compact-dark.png` });
  // Restore the user's preferences (leave no side effects).
  const restoreResp = await page.request.put(`${API}/api/v1/profile/preferences`, {
    headers: { Authorization: `Bearer ${tokenForApi}`, 'X-School-Id': '1', 'Content-Type': 'application/json' },
    data: { ...(await putResp.json()), theme: prefs.theme, accentColor: prefs.accentColor },
  });
  expect(restoreResp.ok(), await restoreResp.text()).toBeTruthy();

  expect(consoleErrors, 'browser console/page errors must be 0').toEqual([]);
});

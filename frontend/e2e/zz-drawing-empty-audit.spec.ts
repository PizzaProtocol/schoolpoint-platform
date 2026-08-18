import { test, expect, type Page, type APIRequestContext } from '@playwright/test';

/**
 * TEMPORARY DIAGNOSTIC — [DRAWING EMPTY STATE AUDIT]
 *
 * Reproduces the reported defect on the real route: a fresh (empty-document)
 * lesson, pencil ON, one stroke drawn → the canvas shows the stroke while the
 * "Начните создавать урок" empty-state stays visible.
 *
 * Captures the app-side logs:
 *   [DRAWING EMPTY STATE AUDIT]  (CanvasViewport, per transition)
 *   [DRAWING COMMIT]             (editorStore.commitDrawingStroke)
 */

const CREDENTIALS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' };

async function login(request: APIRequestContext): Promise<{ token: string; user: unknown }> {
  const res = await request.post('/api/v1/identity/login', { data: CREDENTIALS });
  expect(res.ok(), `login failed: ${res.status()} ${await res.text()}`).toBe(true);
  const body = (await res.json()) as { accessToken: string; user: unknown };
  return { token: body.accessToken, user: body.user };
}

async function createEmptyLesson(request: APIRequestContext, token: string): Promise<number> {
  const res = await request.post('/api/v1/topics/528/lessons', {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok(), `create lesson failed: ${res.status()} ${await res.text()}`).toBe(true);
  const lesson = (await res.json()) as { id: number };
  return lesson.id;
}

async function seedSession(page: Page, session: { token: string; user: unknown }, lessonId: number): Promise<void> {
  await page.addInitScript(
    ({ token, user, id }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
      localStorage.removeItem(`sp.lesson-editor.drawings.v1.${id}`);
      localStorage.removeItem(`sp.lesson-editor.layout.v1.${id}`);
    },
    { token: session.token, user: session.user, id: lessonId },
  );
}

test('DRAWING EMPTY STATE AUDIT: empty lesson → one stroke → empty-state stays visible', async ({ page, request }) => {
  const drawingLogs: string[] = [];
  page.on('console', (msg) => {
    if (msg.text().startsWith('[DRAWING')) drawingLogs.push(msg.text());
  });

  const session = await login(request);
  const lessonId = await createEmptyLesson(request, session.token);
  await seedSession(page, session, lessonId);

  await page.goto(`/content/topics/528/lessons/${lessonId}/edit`);
  await expect(page.locator('.react-flow')).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Карандаш' })).toBeVisible({ timeout: 10000 });

  const emptyState = page.getByText('Начните создавать урок');
  await expect(emptyState).toBeVisible({ timeout: 10000 });
  console.log('EMPTY-STATE VISIBLE BEFORE STROKE: true (fresh lesson, 0 blocks)');

  await page.getByRole('button', { name: 'Карандаш' }).click();
  await expect(page.locator('[data-pencil-surface]')).toBeVisible({ timeout: 5000 });

  const box = await page.locator('.react-flow').boundingBox();
  if (!box) throw new Error('react-flow surface missing');
  const a = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.3 };
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 150, a.y + 80, { steps: 12 });
  await page.mouse.up();

  await expect(page.locator('[data-canvas-block="drawing"]')).toHaveCount(1, { timeout: 5000 });

  console.log('EMPTY-STATE VISIBLE AFTER STROKE:', await emptyState.isVisible().catch(() => false));
  console.log('DRAWING NODE COUNT AFTER STROKE:', await page.locator('[data-canvas-block="drawing"]').count());

  await page.waitForTimeout(300);
  console.log('=== APP LOGS (DRAWING EMPTY STATE AUDIT / DRAWING COMMIT) ===');
  for (const line of drawingLogs) console.log(line);
});

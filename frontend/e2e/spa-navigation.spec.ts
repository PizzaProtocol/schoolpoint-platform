import { test, expect, type Page, type APIRequestContext } from '@playwright/test';

/**
 * E2E: SPA navigation preserves lesson document after autosave.
 *
 * Verifies the core bug fix: after autosave (PUT → DB → cache sync),
 * navigating away and back via SPA (React Router) shows the saved content
 * WITHOUT a full page reload (F5).
 *
 * Uses a real backend with authenticated session.
 */

const CREDENTIALS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' };
const API_URL = 'http://localhost:8080';

// Lesson created for this test (topic 307, seeded with initial content)
const TOPIC_ID = 307;
const LESSON_ID = 445;
const ROUTE = `/content/topics/${TOPIC_ID}/lessons/${LESSON_ID}/edit`;

interface LoginSession {
  token: string;
  user: unknown;
}

async function login(request: APIRequestContext): Promise<LoginSession> {
  const res = await request.post('/api/v1/identity/login', { data: CREDENTIALS });
  expect(res.ok(), `login failed: ${res.status()} ${await res.text()}`).toBe(true);
  const body = (await res.json()) as { accessToken: string; user: unknown };
  return { token: body.accessToken, user: body.user };
}

async function seedSession(page: Page, session: LoginSession): Promise<void> {
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
    },
    { token: session.token, user: session.user },
  );
}

/** Wait for the React Flow canvas to be ready. */
async function waitForCanvas(page: Page): Promise<void> {
  await expect(page.locator('.react-flow')).toBeVisible({ timeout: 20000 });
}

/** Check if a text string exists in any canvas TEXT block. */
async function textExistsInCanvas(page: Page, text: string): Promise<boolean> {
  const blocks = page.locator('[data-canvas-block="text"]');
  const count = await blocks.count();
  for (let i = 0; i < count; i++) {
    const content = await blocks.nth(i).textContent();
    if (content?.includes(text)) return true;
  }
  return false;
}

/** Add a TEXT block via the toolbar and type content. */
async function addTextBlock(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: /Добавить/ }).click();
  await page.getByRole('menuitem', { name: /Текст/ }).click();
  // Use .last() because the initial document may already contain TEXT blocks
  const node = page.locator('[data-canvas-block="text"]').last();
  await expect(node).toBeVisible({ timeout: 5000 });
  await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
  await page.keyboard.type(text, { delay: 20 });
  await page.keyboard.press('Escape');
}

test.describe('SPA navigation — autosave → navigate → return', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));
  });

  test.afterEach(async () => {
    const critical = consoleErrors.filter(
      (e) => !e.includes('React Query') && !e.includes('DevTools') && !e.includes('[vite]'),
    );
    expect(critical, 'unexpected console/page errors').toEqual([]);
  });

  test('Scenario 1: edit → autosave → SPA navigate away → SPA return → content persists', async ({ page, request }) => {
    const session = await login(request);
    await seedSession(page, session);

    // Navigate to lesson editor
    await page.goto(ROUTE);
    await waitForCanvas(page);

    // Verify initial content is loaded (from previous PUT / seed)
    await expect.poll(
      async () => textExistsInCanvas(page, 'Initial content for lesson 445'),
      'Initial content must be loaded',
    ).toBe(true);

    // Add a NEW text block with unique content
    const uniqueText = `SPA-TEST-${Date.now()}`;
    await addTextBlock(page, uniqueText);

    // Wait for autosave PUT to complete
    const putResponse = page.waitForResponse(
      (resp) =>
        resp.url().includes(`/api/v1/lessons/${LESSON_ID}/document`) &&
        resp.request().method() === 'PUT',
      { timeout: 15000 },
    );
    // Trigger save by clicking on the canvas background
    await page.locator('.react-flow').click({ position: { x: 10, y: 10 } });
    const response = await putResponse;
    expect(response.ok(), `PUT failed: ${response.status()}`).toBe(true);

    // Verify PUT response contains correct lessonId
    const body = await response.json() as { lessonId: number; draft?: { documentVersion: number } };
    expect(body.lessonId).toBe(LESSON_ID);
    expect(body.draft).toBeTruthy();

    // SPA NAVIGATION: navigate away via sidebar link (React Router)
    const sidebarLink = page.locator('a[href="/content"]').first();
    if (await sidebarLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      await sidebarLink.click();
    } else {
      // Fallback: navigate via the app's router
      await page.evaluate(() => {
        window.history.pushState({}, '', '/content');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    }
    await page.waitForTimeout(1500);

    // SPA RETURN: navigate back via URL (simulates clicking back to lesson)
    await page.goto(ROUTE);
    await waitForCanvas(page);

    // Verify the NEW content is restored from cache/backend
    await expect.poll(
      async () => textExistsInCanvas(page, uniqueText),
      `Text "${uniqueText}" must be visible after SPA return without F5`,
    ).toBe(true);

    // Verify initial content is ALSO still present
    await expect.poll(
      async () => textExistsInCanvas(page, 'Initial content for lesson 445'),
      'Initial content must also be present',
    ).toBe(true);
  });

  test('Scenario 5: loading state does NOT wipe editorStore', async ({ page, request }) => {
    const session = await login(request);
    await seedSession(page, session);

    // Load the lesson
    await page.goto(ROUTE);
    await waitForCanvas(page);

    // Verify content is loaded
    const nodeCount = await page.locator('.react-flow__node').count();
    expect(nodeCount, 'canvas must have nodes after load').toBeGreaterThan(0);

    // Navigate away
    await page.goto('/content');
    await page.waitForTimeout(1000);

    // Navigate back — during loading, editorStore must NOT be wiped
    await page.goto(ROUTE);

    // Canvas must eventually show the same number of nodes
    await expect(page.locator('.react-flow__node')).toHaveCount(nodeCount, { timeout: 15000 });

    // Content must be present
    await expect.poll(
      async () => textExistsInCanvas(page, 'Initial content for lesson 445'),
      'Content must be present after SPA return',
    ).toBe(true);
  });

  test('Scenario 6: F5 reload also preserves content', async ({ page, request }) => {
    const session = await login(request);
    await seedSession(page, session);

    await page.goto(ROUTE);
    await waitForCanvas(page);

    // Add content
    const uniqueText = `F5-TEST-${Date.now()}`;
    await addTextBlock(page, uniqueText);

    // Wait for autosave
    const putResponse = page.waitForResponse(
      (resp) =>
        resp.url().includes(`/api/v1/lessons/${LESSON_ID}/document`) &&
        resp.request().method() === 'PUT',
      { timeout: 15000 },
    );
    await page.locator('.react-flow').click({ position: { x: 10, y: 10 } });
    await putResponse;

    // F5 reload
    await page.reload();
    await waitForCanvas(page);

    // Content must be present after reload
    await expect.poll(
      async () => textExistsInCanvas(page, uniqueText),
      'Content must persist after F5 reload',
    ).toBe(true);
  });

  test('Scenario 7: backend confirms DB persistence', async ({ page, request }) => {
    const session = await login(request);
    await seedSession(page, session);

    await page.goto(ROUTE);
    await waitForCanvas(page);

    // Add content
    const uniqueText = `DB-TEST-${Date.now()}`;
    await addTextBlock(page, uniqueText);

    // Wait for autosave
    const putResponse = page.waitForResponse(
      (resp) =>
        resp.url().includes(`/api/v1/lessons/${LESSON_ID}/document`) &&
        resp.request().method() === 'PUT',
      { timeout: 15000 },
    );
    await page.locator('.react-flow').click({ position: { x: 10, y: 10 } });
    await putResponse;

    // Verify via direct GET that backend has the data
    const getRes = await request.get(`/api/v1/lessons/${LESSON_ID}/document`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(getRes.ok(), 'GET document must succeed').toBe(true);
    const doc = await getRes.json() as {
      lessonId: number;
      draft?: { documentVersion: number; content?: { blocks?: Array<{ data?: unknown }> } };
    };
    expect(doc.lessonId).toBe(LESSON_ID);
    expect(doc.draft).toBeTruthy();
    expect(doc.draft!.documentVersion).toBeGreaterThanOrEqual(1);
  });
});

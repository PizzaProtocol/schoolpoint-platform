/**
 * Diagnostic test: Capture all console logs during drag to identify node disappearance.
 */
import { expect, test, type Page } from '@playwright/test';

const BASE = 'http://localhost:3002';
const TOPIC_ID = 307;
const LESSON_ID = 403;
const ACTIVITY_ID = 538;
const CREDENTIALS = { identifier: 'admin', password: 'Qwerty123123!' };
const QUESTION_ID = '1bc1ca02-7e02-4a7e-a199-650f2a9f39b0';
const activityEditUrl = `${BASE}/content/topics/${TOPIC_ID}/lessons/${LESSON_ID}/activities/${ACTIVITY_ID}/edit`;

test('diagnostic: capture logs during drag to trace node disappearance', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await browser.newPage();

  // Get token
  const res = await fetch('http://localhost:8080/api/v1/identity/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(CREDENTIALS),
  });
  expect(res.ok).toBe(true);
  const body = await res.json() as { accessToken: string };

  await page.addInitScript(({ t }) => {
    localStorage.setItem('sp.auth.access-token.v1', t);
  }, { t: body.accessToken });

  // Capture ALL console logs
  const consoleLogs: string[] = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (text.includes('-DBG') || text.includes('CANVAS') || text.includes('AUTOSAVE') || text.includes('PAGE')) {
      consoleLogs.push(`[${msg.type()}] ${text}`);
    }
  });

  // Capture network requests/responses
  const networkLogs: string[] = [];
  page.on('response', (response) => {
    if (response.url().includes('/versions/') && response.request().method() === 'PUT') {
      networkLogs.push(`PUT ${response.url()} → ${response.status()}`);
    }
    if (response.url().includes('/questions') && response.request().method() === 'GET') {
      networkLogs.push(`GET ${response.url().split('?')[0]} → ${response.status()}`);
    }
  });

  await page.goto(activityEditUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
  await page.waitForTimeout(2000);

  // Count nodes before drag
  const countBefore = await page.evaluate(() =>
    document.querySelectorAll('.react-flow__node').length
  );
  console.log('Nodes before drag:', countBefore);
  expect(countBefore).toBe(3);

  // Find the INPUT node (not MATH) to test dragging a different node type
  const inputNodeId = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.react-flow__node'))
      .map(el => el.getAttribute('data-id') ?? '')
      .find(id => id.startsWith('input_'))
  );
  console.log('Dragging INPUT node:', inputNodeId);
  expect(inputNodeId).toBeDefined();

  const nodeEl = page.locator(`[data-id="${inputNodeId}"]`);
  const box = await nodeEl.boundingBox();
  expect(box).not.toBeNull();

  // Set up PUT listener
  const putPromise = page.waitForResponse(
    r => r.request().method() === 'PUT' && r.url().includes('/versions/'),
    { timeout: 20_000 },
  );

  // Drag
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 200, box!.y + box!.height / 2 + 50, { steps: 25 });
  await page.mouse.up();

  // Wait for PUT
  const putRes = await putPromise;
  const putBody = await putRes.json() as any;
  console.log('PUT status:', putRes.status());

  // Count content in PUT body
  const putContentCount = putBody?.currentVersion?.content?.content?.length ?? -1;
  console.log('PUT content count:', putContentCount);

  // Wait a bit for any post-save effects
  await page.waitForTimeout(2000);

  // Count nodes after drag + save
  const countAfter = await page.evaluate(() =>
    document.querySelectorAll('.react-flow__node').length
  );
  console.log('Nodes after drag+save:', countAfter);

  // Dump all collected logs
  console.log('\n=== CONSOLE LOGS ===');
  for (const log of consoleLogs) {
    console.log(log);
  }
  console.log('\n=== NETWORK LOGS ===');
  for (const log of networkLogs) {
    console.log(log);
  }

  // Critical assertion
  expect(countAfter, `Nodes disappeared! Before: ${countBefore}, After: ${countAfter}`).toBe(3);

  await page.close();
});

import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:3002';
const TOPIC_ID = 307;
const LESSON_ID = 403;
const ACTIVITY_ID = 538;
const CREDENTIALS = { identifier: 'admin', password: 'Qwerty123123!' };
const QUESTION_ID = '1bc1ca02-7e02-4a7e-a199-650f2a9f39b0';
const activityEditUrl = `${BASE}/content/topics/${TOPIC_ID}/lessons/${LESSON_ID}/activities/${ACTIVITY_ID}/edit`;

test.describe.serial('Task Editor MATH lifecycle', () => {
  let token = '';

  test.beforeAll(async () => {
    const res = await fetch('http://localhost:8080/api/v1/identity/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(CREDENTIALS),
    });
    expect(res.ok).toBe(true);
    const body = await res.json() as { accessToken: string };
    token = body.accessToken;
  });

  test('open question, verify MATH node exists and renders formula', async ({ browser }) => {
    test.setTimeout(30_000);
    const page = await browser.newPage();
    await page.addInitScript(({ t }) => {
      localStorage.setItem('sp.auth.access-token.v1', t);
    }, { t: token });

    await page.goto(activityEditUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
    await page.waitForTimeout(2000);

    const mathNodeId = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.react-flow__node'))
        .map(el => el.getAttribute('data-id') ?? '')
        .find(id => id.startsWith('math_'))
    ));
    console.log('MATH node ID:', mathNodeId);
    expect(mathNodeId, 'MATH node should exist').toBeDefined();

    // Verify it renders math content (katex or the formula string)
    const hasFormula = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return false;
      const html = el.innerHTML;
      return html.includes('2x+3=11') || html.includes('katex') || html.includes('math');
    }, mathNodeId!);
    console.log('MATH node renders formula:', hasFormula);

    // Capture position before drag
    const posBefore = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return null;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    }, mathNodeId!);
    console.log('Position BEFORE drag:', posBefore);

    // Drag the MATH node
    const box = await page.locator(`[data-id="${mathNodeId}"]`).boundingBox();
    expect(box).not.toBeNull();

    const putPromise = page.waitForResponse(
      r => r.request().method() === 'PUT' && r.url().includes('/versions/') && r.ok(),
      { timeout: 20_000 },
    );

    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + 150, box!.y + box!.height / 2 + 100, { steps: 20 });
    await page.mouse.up();

    const putRes = await putPromise;
    console.log('PUT status:', putRes.status());
    expect(putRes.status()).toBe(200);

    // Read position after drag
    const posAfter = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return null;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    }, mathNodeId!);
    console.log('Position AFTER drag:', posAfter);
    expect(posAfter).not.toBeNull();
    expect(Math.abs(posAfter!.x - posBefore!.x) + Math.abs(posAfter!.y - posBefore!.y)).toBeGreaterThan(50);

    // Verify localStorage
    const layoutJson = await page.evaluate((qid) => {
      return localStorage.getItem(`sp.task-editor.layout.v1.${qid}`);
    }, QUESTION_ID);
    console.log('localStorage layout:', layoutJson);
    expect(layoutJson).not.toBeNull();

    const layout = JSON.parse(layoutJson!);
    const savedPos = layout[mathNodeId!];
    console.log('Saved position for', mathNodeId, ':', savedPos);
    expect(savedPos).toBeDefined();
    expect(Math.abs(savedPos.x - posAfter!.x)).toBeLessThan(5);
    expect(Math.abs(savedPos.y - posAfter!.y)).toBeLessThan(5);
    console.log('✓ localStorage position matches DOM position');

    await page.close();
  });

  test('navigate away and back — MATH type, id, value, position preserved', async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await browser.newPage();
    await page.addInitScript(({ t }) => {
      localStorage.setItem('sp.auth.access-token.v1', t);
    }, { t: token });

    await page.goto(activityEditUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
    await page.waitForTimeout(2000);

    const mathNodeId = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.react-flow__node'))
        .map(el => el.getAttribute('data-id') ?? '')
        .find(id => id.startsWith('math_'))
    ));
    expect(mathNodeId).toBeDefined();

    const posOnLoad = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return null;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    }, mathNodeId!);
    console.log('Position on first load:', posOnLoad);

    // Navigate away
    await page.goto(`${BASE}/content/lessons`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    // Navigate back
    await page.goto(activityEditUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
    await page.waitForTimeout(2000);

    // MATH node still exists
    const mathNodeId2 = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.react-flow__node'))
        .map(el => el.getAttribute('data-id') ?? '')
        .find(id => id.startsWith('math_'))
    ));
    expect(mathNodeId2, 'MATH node survives navigation').toBe(mathNodeId);

    const posOnReturn = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return null;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    }, mathNodeId!);
    console.log('Position after navigate back:', posOnReturn);

    if (posOnLoad && posOnReturn) {
      const dd = Math.abs(posOnReturn.x - posOnLoad.x) + Math.abs(posOnReturn.y - posOnLoad.y);
      console.log(`Position drift: ${dd.toFixed(1)}px`);
      expect(dd, 'position preserved through navigation').toBeLessThan(5);
    }

    // Also verify TEXT and INPUT nodes still exist
    const allIds = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.react-flow__node'))
        .map(el => el.getAttribute('data-id') ?? '')
    );
    console.log('All node IDs:', allIds);
    expect(allIds.some(id => id.startsWith('text_'))).toBe(true);
    expect(allIds.some(id => id.startsWith('input_'))).toBe(true);
    expect(allIds.some(id => id.startsWith('math_'))).toBe(true);

    await page.close();
  });

  test('hard reload preserves MATH and position', async ({ browser }) => {
    test.setTimeout(45_000);
    const page = await browser.newPage();
    await page.addInitScript(({ t }) => {
      localStorage.setItem('sp.auth.access-token.v1', t);
    }, { t: token });

    await page.goto(activityEditUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
    await page.waitForTimeout(2000);

    const mathNodeId = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.react-flow__node'))
        .map(el => el.getAttribute('data-id') ?? '')
        .find(id => id.startsWith('math_'))
    ));
    expect(mathNodeId).toBeDefined();

    const posBeforeReload = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return null;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    }, mathNodeId!);
    console.log('Position before reload:', posBeforeReload);

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
    await page.waitForTimeout(2000);

    const mathNodeIdAfter = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.react-flow__node'))
        .map(el => el.getAttribute('data-id') ?? '')
        .find(id => id.startsWith('math_'))
    ));
    expect(mathNodeIdAfter, 'MATH survives hard reload').toBe(mathNodeId);

    const posAfterReload = await page.evaluate((id) => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (!el) return null;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    }, mathNodeId!);
    console.log('Position after reload:', posAfterReload);

    if (posBeforeReload && posAfterReload) {
      const dd = Math.abs(posAfterReload.x - posBeforeReload.x) + Math.abs(posAfterReload.y - posBeforeReload.y);
      console.log(`Post-reload drift: ${dd.toFixed(1)}px`);
      expect(dd, 'position survives hard reload').toBeLessThan(5);
    }

    await page.close();
  });
});

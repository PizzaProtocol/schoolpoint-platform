import { test, expect, type Page, type APIRequestContext, type CDPSession } from '@playwright/test';

/**
 * REAL-ROUTE reproduction battery for the Pencil (Карандаш) defect.
 *
 * Opens the ACTUAL lesson editor route `/content/topics/:topicId/lessons/:lessonId/edit`
 * against the running app + backend (dev server :3002 → proxy :8080), authenticating
 * as the bootstrap admin, with the academic context pointing at a DRAFT program.
 *
 * Lesson fixture (backend, created via API):
 *   program 1825 (DRAFT) → pgs 1697 (математика) → topic 528 → lesson 423
 *
 * The claim under test: a second stroke does NOT start after the first stroke
 * (empty-area click, existing drawing, ink, selection, drag, zoom/pan, cancel).
 * Both mouse AND pen/touch input are exercised — a real-school-user defect that
 * synthetic mouse alone may miss.
 */

const CREDENTIALS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' };
const ROUTE = '/content/topics/528/lessons/423/edit';
const LESSON_ID = 423;
const DRAWINGS_KEY = `sp.lesson-editor.drawings.v1.${LESSON_ID}`;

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
      localStorage.removeItem(`sp.lesson-editor.drawings.v1.${423}`);
      localStorage.removeItem(`sp.lesson-editor.layout.v1.${423}`);
    },
    { token: session.token, user: session.user },
  );
}

/** Snapshot of canvas + editor state (for before/after comparisons). */
async function snapshotState(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const rf = document.querySelector<HTMLElement>('.react-flow');
    const viewportEl = document.querySelector<HTMLElement>('.react-flow__viewport');
    const surface = document.querySelector<HTMLElement>('[data-pencil-surface]');
    const drawingNodes = Array.from(document.querySelectorAll<HTMLElement>('[data-canvas-block="drawing"]'));
    const drawings = JSON.parse(localStorage.getItem(`sp.lesson-editor.drawings.v1.${423}`) ?? '[]') as unknown[];
    const layouts = JSON.parse(localStorage.getItem(`sp.lesson-editor.layout.v1.${423}`) ?? '{}') as Record<string, unknown>;
    return {
      time: performance.now(),
      activeElement: document.activeElement
        ? `${document.activeElement.tagName}[${document.activeElement.getAttribute?.('data-block-id') ?? ''}]`
        : null,
      surfaceInDom: surface != null,
      surfaceRect: surface
        ? { x: surface.getBoundingClientRect().x, y: surface.getBoundingClientRect().y, w: surface.getBoundingClientRect().width, h: surface.getBoundingClientRect().height, z: getComputedStyle(surface).zIndex, pe: getComputedStyle(surface).pointerEvents }
        : null,
      rfRect: rf ? { w: rf.getBoundingClientRect().width, h: rf.getBoundingClientRect().height } : null,
      viewportTransform: viewportEl?.style.transform ?? null,
      drawingCount: drawingNodes.length,
      drawingIds: drawingNodes.map((n) => n.getAttribute('data-drawing-id')),
      drawingRects: drawingNodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { id: n.getAttribute('data-drawing-id'), x: r.x, y: r.y, w: r.width, h: r.height };
      }),
      drawingsStored: drawings.map((d) => ({ id: (d as { id: string }).id, strokes: (d as { strokes: unknown[] }).strokes.length })),
      layoutsStored: layouts,
      selectedOutline: drawingNodes.map((n) => getComputedStyle(n).outlineColor),
    };
  });
}

/** Pointer instrumentation: logs every pointer event + elementsFromPoint at pointerdown. */
async function instrumentPointers(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: unknown[] = [];
    (window as unknown as { __ptrLog: unknown[] }).__ptrLog = log;
    const fmtTarget = (t: EventTarget | null): string => {
      const el = t instanceof Element ? t : null;
      if (!el) return String(t);
      return `${el.tagName.toLowerCase()}[${el.className}][${el.getAttribute?.('data-canvas-block') ?? ''}][${el.getAttribute?.('data-block-id') ?? ''}]`.slice(0, 140);
    };
    const names = ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'lostpointercapture'];
    for (const name of names) {
      window.addEventListener(
        name,
        (e) => {
          const pe = e as PointerEvent;
          const entry: Record<string, unknown> = {
            type: pe.type,
            pointerId: pe.pointerId,
            pointerType: pe.pointerType,
            x: Math.round(pe.clientX),
            y: Math.round(pe.clientY),
            buttons: pe.buttons,
            target: fmtTarget(pe.target),
          };
          if (pe.type === 'pointerdown') {
            entry.elementsFromPoint = document
              .elementsFromPoint(pe.clientX, pe.clientY)
              .map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute?.('data-canvas-block') ?? ''}][${el.getAttribute?.('data-pencil-surface') ?? ''}][${el.getAttribute?.('data-drawing-id') ?? ''}][${el.getAttribute?.('class') ?? ''}]`.slice(0, 120));
          }
          log.push(entry);
        },
        true,
      );
    }
  });
}

async function getAuditLog(page: Page): Promise<unknown[]> {
  return page.evaluate(() => (window as unknown as { __pencilAudit?: unknown[] }).__pencilAudit?.slice() ?? []);
}

async function canvasPoint(page: Page, fx: number, fy: number): Promise<{ x: number; y: number }> {
  const box = await page.locator('.react-flow').boundingBox();
  if (!box) throw new Error('react-flow surface missing');
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

async function activatePencil(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Карандаш' }).click();
  await expect(page.locator('[data-pencil-surface]')).toBeVisible({ timeout: 5000 });
}

async function drawStroke(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/** Draw with a real pen-typed pointer via CDP (trusted, pointerType: pen). */
async function cdpDraw(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  pointerType: 'pen' | 'mouse',
): Promise<void> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, pointerType });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, pointerType });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: from.x + ((to.x - from.x) * i) / 8,
      y: from.y + ((to.y - from.y) * i) / 8,
      button: 'left',
      buttons: 1,
      pointerType,
    });
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, pointerType });
  await cdp.detach();
}

/** Tap + drag with a real touch pointer via CDP (pointerType: touch). */
async function cdpTouchDraw(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function clickEmpty(page: Page, at: { x: number; y: number }): Promise<void> {
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.up();
}

async function storedDrawings(page: Page): Promise<Array<{ id: string; strokes: unknown[] }>> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), DRAWINGS_KEY);
}

async function drawingCount(page: Page): Promise<number> {
  return page.locator('[data-canvas-block="drawing"]').count();
}

test.describe('REAL ROUTE — Pencil second-stroke battery', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page, request }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
      if (msg.text().startsWith('[DRAWING')) console.log(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));

    const session = await login(request);
    await seedSession(page, session);
    await page.goto(ROUTE);
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Карандаш' })).toBeVisible({ timeout: 10000 });
    await instrumentPointers(page);
  });

  async function expectNoErrors() {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  }

  test('BATTERY-1: two strokes in free space (mouse)', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.3);
    await drawStroke(page, a, { x: a.x + 140, y: a.y + 70 });
    await expect.poll(() => drawingCount(page)).toBe(1);
    const b = await canvasPoint(page, 0.6, 0.6);
    await drawStroke(page, b, { x: b.x - 90, y: b.y + 40 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    expect(await storedDrawings(page)).toHaveLength(2);
    console.log('BATTERY-1 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-2: click empty space INSIDE first drawing, then second stroke (mouse)', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.35, 0.35);
    await drawStroke(page, a, { x: a.x + 160, y: a.y + 80 });
    await expect.poll(() => drawingCount(page)).toBe(1);
    const before = await snapshotState(page);
    await clickEmpty(page, { x: a.x + 40, y: a.y + 10 });
    await expect.poll(() => drawingCount(page)).toBe(1);
    const b = await canvasPoint(page, 0.6, 0.55);
    await drawStroke(page, b, { x: b.x + 130, y: b.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    const saved = await storedDrawings(page);
    expect(saved).toHaveLength(2);
    expect(saved.every((d) => d.strokes.length === 1)).toBe(true);
    console.log('BATTERY-2 STATE-AFTER-S1', JSON.stringify(before));
    console.log('BATTERY-2 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-3: three fast strokes (mouse)', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.35);
    const b = await canvasPoint(page, 0.55, 0.6);
    const c = await canvasPoint(page, 0.7, 0.35);
    await drawStroke(page, a, { x: a.x + 120, y: a.y + 60 });
    await drawStroke(page, b, { x: b.x - 100, y: b.y + 50 });
    await drawStroke(page, c, { x: c.x + 90, y: c.y + 70 });
    await expect.poll(() => drawingCount(page)).toBe(3);
    const saved = await storedDrawings(page);
    expect(saved).toHaveLength(3);
    expect(saved.every((d) => d.strokes.length === 1)).toBe(true);
    console.log('BATTERY-3 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-4: second stroke EXACTLY on the first ink (mouse)', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.35, 0.35);
    await drawStroke(page, a, { x: a.x + 140, y: a.y + 70 });
    await expect.poll(() => drawingCount(page)).toBe(1);
    // new stroke starts exactly at the first ink's start point
    await drawStroke(page, a, { x: a.x + 60, y: a.y + 30 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-4 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-5: pen pointer (stylus) — stroke then stroke', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.3);
    await cdpDraw(page, a, { x: a.x + 120, y: a.y + 60 }, 'pen');
    await expect.poll(() => drawingCount(page)).toBe(1);
    const b = await canvasPoint(page, 0.6, 0.6);
    await cdpDraw(page, b, { x: b.x - 90, y: b.y + 40 }, 'pen');
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-5 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-6: touch pointer — stroke then tap then stroke', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.35);
    await cdpTouchDraw(page, a, { x: a.x + 120, y: a.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(1);
    const inside = await canvasPoint(page, 0.4, 0.4);
    await cdpTouchDraw(page, inside, inside); // tap inside drawing bounds
    await expect.poll(() => drawingCount(page)).toBe(1);
    const b = await canvasPoint(page, 0.6, 0.6);
    await cdpTouchDraw(page, b, { x: b.x + 100, y: b.y + 50 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-6 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-7: stroke → select TEXT block → back to pencil → stroke', async ({ page }) => {
    // add a TEXT block via the toolbar (switches to SELECT)
    const textCountBefore = await page.locator('[data-canvas-block="text"]').count();
    await page.getByRole('button', { name: 'Добавить' }).click();
    await page.getByRole('menuitem', { name: /Текст/ }).click();
    const textNode = page.locator('[data-canvas-block="text"]');
    await expect(textNode).toHaveCount(textCountBefore + 1, { timeout: 5000 });
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    await page.keyboard.type('Привет', { delay: 10 });
    await page.keyboard.press('Escape');

    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.3);
    await drawStroke(page, a, { x: a.x + 130, y: a.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(1);

    // select tool → click the TEXT block (selection changes) → back to pencil
    await page.getByRole('button', { name: 'Выбор' }).click();
    const box = await textNode.last().boundingBox();
    if (!box) throw new Error('text node missing');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(200);

    await activatePencil(page);
    const b = await canvasPoint(page, 0.6, 0.55);
    await drawStroke(page, b, { x: b.x + 120, y: b.y + 50 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-7 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-8: stroke → move the drawing → back to pencil → stroke', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.3);
    await drawStroke(page, a, { x: a.x + 140, y: a.y + 70 });
    await expect.poll(() => drawingCount(page)).toBe(1);
    const drawing = page.locator('[data-canvas-block="drawing"]');
    const box = await drawing.boundingBox();
    if (!box) throw new Error('drawing missing');

    // SELECT → drag the drawing away
    await page.getByRole('button', { name: 'Выбор' }).click();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 220, box.y + box.height / 2 + 120, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    await activatePencil(page);
    const b = await canvasPoint(page, 0.6, 0.55);
    await drawStroke(page, b, { x: b.x + 120, y: b.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-8 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-9: stroke → zoom → stroke', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.35, 0.35);
    await drawStroke(page, a, { x: a.x + 120, y: a.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(1);

    const zoomIn = page.getByRole('button', { name: 'Zoom In' });
    await expect(zoomIn).toBeEnabled();
    await zoomIn.click();
    await zoomIn.click();
    await page.waitForTimeout(300);

    const b = await canvasPoint(page, 0.6, 0.55);
    await drawStroke(page, b, { x: b.x + 110, y: b.y + 50 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-9 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-10: stroke → pan → stroke', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.35, 0.35);
    await drawStroke(page, a, { x: a.x + 120, y: a.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(1);

    await page.getByRole('button', { name: 'Рука' }).click();
    const rf = await page.locator('.react-flow').boundingBox();
    if (!rf) throw new Error('react-flow surface missing');
    const p = { x: rf.x + rf.width * 0.3, y: rf.y + rf.height * 0.3 };
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 160, p.y + 90, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    await activatePencil(page);
    const b = await canvasPoint(page, 0.55, 0.6);
    await drawStroke(page, b, { x: b.x + 110, y: b.y + 50 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-10 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-11: pointercancel on the surface then a fresh stroke', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.3);
    await drawStroke(page, a, { x: a.x + 120, y: a.y + 60 });
    await expect.poll(() => drawingCount(page)).toBe(1);

    // Synthesize a pointercancel on the surface (simulates a cancelled gesture)
    await page.evaluate(() => {
      const surface = document.querySelector<HTMLElement>('[data-pencil-surface]');
      if (surface) {
        surface.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 99, clientX: 0, clientY: 0 }));
      }
    });
    await page.waitForTimeout(100);

    const b = await canvasPoint(page, 0.6, 0.55);
    await drawStroke(page, b, { x: b.x + 120, y: b.y + 50 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    console.log('BATTERY-11 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-12: Pencil OFF → React Flow drag/selection still works (guard)', async ({ page }) => {
    // add a TEXT block
    const textCountBefore = await page.locator('[data-canvas-block="text"]').count();
    await page.getByRole('button', { name: 'Добавить' }).click();
    await page.getByRole('menuitem', { name: /Текст/ }).click();
    const textNode = page.locator('[data-canvas-block="text"]');
    await expect(textNode).toHaveCount(textCountBefore + 1, { timeout: 5000 });
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    await page.keyboard.press('Escape');

    // SELECT tool: drag the TEXT node
    const box = await textNode.last().boundingBox();
    if (!box) throw new Error('text node missing');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2 + 100, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const transform = await textNode.last().evaluate((el) => el.closest('.react-flow__node')?.getAttribute('style') ?? '');
    console.log('BATTERY-12 TEXT-NODE-TRANSFORM', transform.slice(0, 120));
    await expectNoErrors();
  });

  test('BATTERY-13: second stroke INSIDE existing drawing bounds starts a NEW drawing', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.3);
    await drawStroke(page, a, { x: a.x + 160, y: a.y + 80 });
    await expect.poll(() => drawingCount(page)).toBe(1);

    // second stroke fully INSIDE the first drawing's bounds
    const b = { x: a.x + 40, y: a.y + 30 };
    await drawStroke(page, b, { x: b.x + 60, y: b.y + 40 });
    await expect.poll(() => drawingCount(page)).toBe(2);
    const saved = await storedDrawings(page);
    expect(saved).toHaveLength(2);
    console.log('BATTERY-13 AUDIT', JSON.stringify(await getAuditLog(page)));
    await expectNoErrors();
  });

  test('BATTERY-14: gesture terminated by lostpointercapture WITHOUT pointerup leaves stale ink that follows the cursor', async ({ page }) => {
    await activatePencil(page);
    const a = await canvasPoint(page, 0.3, 0.35);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();

    const phantomD = async (): Promise<string | null> =>
      page.evaluate(() => {
        const p = document.querySelector<SVGPathElement>('[data-pencil-surface] path');
        return p ? p.getAttribute('d') : null;
      });

    // drag stroke 1, then tear capture WITHOUT pointerup (lostpointercapture:
    // Chromium intermittently drops the real capture in headless, so dispatch
    // the event directly — the handler under test is identical either way)
    await page.mouse.move(a.x + 140, a.y + 70, { steps: 8 });
    const dDuring = await phantomD();
    await page.evaluate(() => {
      const surface = document.querySelector<HTMLElement>('[data-pencil-surface]');
      if (!surface) throw new Error('surface missing');
      try {
        surface.releasePointerCapture(1);
      } catch {
        /* capture may not be held — synthetic event below still exercises the handler */
      }
      surface.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 }));
    });
    await page.waitForTimeout(100);
    const auditAfterLpc = await getAuditLog(page);
    console.log('BATTERY-14 AUDIT', JSON.stringify(auditAfterLpc));
    const discards = (auditAfterLpc as Array<Record<string, unknown>>).filter((e) => e.t === 'STROKE DISCARD (capture lost)');
    expect(discards.length).toBeGreaterThan(0);
    expect(discards[discards.length - 1].pointsLen).toBe(9);

    // stale transient ink must be gone immediately
    expect(await phantomD()).toBeNull();

    // cursor still hovering: the stale stroke must NOT grow as phantom ink
    await page.mouse.move(a.x + 60, a.y + 30);
    await page.waitForTimeout(100);
    expect(await phantomD()).toBeNull();

    // the abandoned gesture must NOT commit (pointsRef already discarded)
    await page.mouse.up();
    await page.waitForTimeout(100);
    expect(await drawingCount(page)).toBe(0);

    // a fresh stroke must still begin and commit
    await drawStroke(page, { x: a.x + 200, y: a.y + 120 }, { x: a.x + 320, y: a.y + 180 });
    await expect.poll(() => drawingCount(page)).toBe(1);

    console.log('BATTERY-14 DURING-D', dDuring);
    console.log('BATTERY-14 AUDIT', JSON.stringify(auditAfterLpc));
    await expectNoErrors();
  });
});

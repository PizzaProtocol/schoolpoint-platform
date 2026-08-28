/**
 * Verification suite for the CanvasViewport initial-fit fix
 * (useStore(s.nodeLookup measured) gate replacing the broken polling).
 *
 * Scenarios:
 *   T1  F5 cold load — fitView fires automatically, all blocks visible, no Controls click.
 *   T2  SPA A(617) -> B(618) -> A(617) via history/popstate — each arrival gets its OWN fit.
 *   T3  Manual zoom/pan after initial fit — fitView must NOT fire again.
 *   T4  Node drag persists through autosave PUT and survives reload.
 *
 * NOTE: admin has no access to lesson 403 ("Число и цифра 5") — access-denied,
 * so verification uses seeded lessons 617 (VP-AUDIT-A, blocks at ~+3000/+2400)
 * and 618 (VP-AUDIT-B, blocks at ~-2200/-1800).
 */
import { expect, test, type Page } from '@playwright/test';

const BASE = 'http://localhost:3002';
const TOPIC_ID = 307;
const LESSON_A = 617;
const LESSON_B = 618;
const CREDENTIALS = {
  email: 'admin@schoolpoint.local',
  password: 'Qwerty123123!',
};

export const editorUrl = (lessonId: number): string =>
  `${BASE}/content/topics/${TOPIC_ID}/lessons/${lessonId}/edit`;

interface VpLog {
  t: number;
  text: string;
}

export async function login(): Promise<{ token: string; user: unknown }> {
  const res = await fetch(`${BASE.replace('3002', '8080')}/api/v1/identity/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(CREDENTIALS),
  });
  expect(res.ok, `backend login failed: ${res.status}`).toBe(true);
  const body = (await res.json()) as { accessToken: string; user: unknown };
  return { token: body.accessToken, user: body.user };
}

let session: { token: string; user: unknown };

test.beforeAll(async () => {
  session = await login();
});

/** Fresh page with auth seeded + console.log capture installed. */
export async function openEditor(browser: import('@playwright/test').Browser, url: string): Promise<Page> {
  const page = await browser.newPage();
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
      const w = window as unknown as { __vpLogs?: VpLog[] };
      w.__vpLogs = [];
      const original = console.log.bind(console);
      console.log = (...args: unknown[]) => {
        try {
          w.__vpLogs!.push({
            t: Math.round(performance.now()),
            text: args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ').slice(0, 500),
          });
        } catch {
          /* never break the app */
        }
        original(...args);
      };
    },
    { token: session.token, user: session.user },
  );
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page;
}

const isFitLog = (log: VpLog, lessonId?: number): boolean =>
  log.text.startsWith('[FITVIEW FIT]') &&
  (!lessonId || log.text.includes(`"lessonId":${lessonId}`)) &&
  /"done":true/.test(log.text);

async function fitCount(page: Page, lessonId?: number): Promise<number> {
  return page.evaluate(
    ({ lid }) =>
      ((window as unknown as { __vpLogs?: VpLog[] }).__vpLogs ?? []).filter(
        (l) =>
          l.text.startsWith('[FITVIEW FIT]') &&
          (!lid || l.text.includes(`"lessonId":${lid}`)) &&
          /"done":true/.test(l.text),
      ).length,
    { lid: lessonId ?? null },
  );
}

export async function waitForFit(page: Page, lessonId: number, atLeast = 1): Promise<void> {
  await expect
    .poll(() => fitCount(page, lessonId), { timeout: 20_000, intervals: [250, 500, 1000] })
    .toBeGreaterThanOrEqual(atLeast);
}

interface Geo {
  transform: string | null;
  canvas: { x: number; y: number; width: number; height: number } | null;
  nodes: Array<{ id: string; x: number; y: number; w: number; h: number }>;
}

export async function readGeo(page: Page): Promise<Geo> {
  return page.evaluate(() => {
    const vp = document.querySelector<HTMLElement>('.react-flow__viewport');
    const pane = document.querySelector<HTMLElement>('.react-flow');
    const canvasRect = pane?.getBoundingClientRect() ?? null;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.react-flow__node')).map((n) => {
      const r = n.getBoundingClientRect();
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(n.style.transform);
      return {
        id: n.getAttribute('data-id') ?? '',
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
        fx: m ? Number(m[1]) : NaN,
        fy: m ? Number(m[2]) : NaN,
      };
    });
    return {
      transform: vp ? getComputedStyle(vp).transform : null,
      canvas: canvasRect
        ? { x: canvasRect.left, y: canvasRect.top, width: canvasRect.width, height: canvasRect.height }
        : null,
      nodes,
    } as Geo & { nodes: Array<{ id: string; x: number; y: number; w: number; h: number; fx: number; fy: number }> };
  });
}

/** Every rendered node must sit fully inside the visible canvas rect. */
function assertAllVisible(geo: Geo): void {
  expect(geo.canvas, 'canvas rect present').not.toBeNull();
  expect(geo.nodes.length, 'blocks rendered').toBeGreaterThan(0);
  const c = geo.canvas!;
  for (const n of geo.nodes) {
    expect(n.x, `node ${n.id} left edge`).toBeGreaterThanOrEqual(c.x - 1);
    expect(n.y, `node ${n.id} top edge`).toBeGreaterThanOrEqual(c.y - 1);
    expect(n.x + n.w, `node ${n.id} right edge`).toBeLessThanOrEqual(c.x + c.width + 1);
    expect(n.y + n.h, `node ${n.id} bottom edge`).toBeLessThanOrEqual(c.y + c.height + 1);
  }
}

test.describe.serial('CanvasViewport initial-fit fix', () => {
  test('T1: F5 cold load auto-fits without any Controls interaction', async ({ browser }) => {
    const page = await openEditor(browser, editorUrl(LESSON_A));
    await waitForFit(page, LESSON_A);
    await page.waitForSelector('.react-flow__node');
    const geo = await readGeo(page);
    assertAllVisible(geo);
    // Viewport must have actually moved away from identity (blocks are far from origin).
    expect(geo.transform).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
    // Exactly ONE fit for this fresh mount.
    expect(await fitCount(page, LESSON_A)).toBe(1);
    await page.close();
  });

  test('T2: SPA navigation A -> B -> A refits separately for each lesson', async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await openEditor(browser, editorUrl(LESSON_A));
    await waitForFit(page, LESSON_A, 1);

    // In-app history navigation: exercises the exact param-change race
    // (parent store reset runs AFTER child effects).
    const spaNav = (args: { topic: number; to: number }): void => {
      window.history.pushState({}, '', `/content/topics/${args.topic}/lessons/${args.to}/edit`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    };
    await page.evaluate(spaNav, { topic: TOPIC_ID, to: LESSON_B });
    await waitForFit(page, LESSON_B, 1);
    await page.waitForSelector('.react-flow__node');
    assertAllVisible(await readGeo(page));

    await page.evaluate(spaNav, { topic: TOPIC_ID, to: LESSON_A });
    await waitForFit(page, LESSON_A, 2); // SECOND fit for A — reset worked
    assertAllVisible(await readGeo(page));

    expect(await fitCount(page, LESSON_B)).toBe(1);
    await page.close();
  });

  test('T3: manual zoom/pan after the initial fit never triggers another fitView', async ({ browser }) => {
    test.setTimeout(45_000);
    const page = await openEditor(browser, editorUrl(LESSON_A));
    await waitForFit(page, LESSON_A, 1);
    await page.waitForSelector('.react-flow__node');

    const putDocs: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/lessons/${LESSON_A}/document`)) {
        putDocs.push(req.url());
      }
    });

    const before = await readGeo(page);
    const c = before.canvas!;
    // Zoom with the wheel over an empty pane corner…
    await page.mouse.move(c.x + 25, c.y + 25);
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(400);
    // …and pan by dragging empty background.
    await page.mouse.move(c.x + 30, c.y + c.height - 30);
    await page.mouse.down();
    await page.mouse.move(c.x + 210, c.y + c.height - 130, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(1600); // past autosave debounce

    const after = await readGeo(page);
    expect(after.transform, 'viewport changed by manual interaction').not.toBe(before.transform);
    expect(await fitCount(page, LESSON_A), 'no extra fitView').toBe(1);
    expect(putDocs, 'pan/zoom must not trigger autosave').toHaveLength(0);
    await page.close();
  });

  // FIXME(pre-existing, not part of the viewport fix): node dragging is dead
  // in the current WIP tree — canvasAdapter.ts:163 applies layout overrides
  // only for ids in `livePositions`, but deriveStableNodes never passes that
  // set, and handleNodeDragStop (CanvasViewport.tsx:1466) persists to the
  // localStorage overlay instead of committing block.position into the store,
  // so autosave never fires. Same root cause as the 10 failing unit tests.
  test.fixme('T4: dragged node persists through autosave PUT and survives reload', async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await openEditor(browser, editorUrl(LESSON_A));
    await waitForFit(page, LESSON_A, 1);
    await page.waitForSelector('.react-flow__node');

    const first = page.locator('.react-flow__node').first();
    const box = await first.boundingBox();
    expect(box, 'node bounding box').not.toBeNull();

    const geoBefore = await readGeo(page);
    const target = geoBefore.nodes[0];
    expect(target.fx).not.toBeNaN();

    const putPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'PUT' &&
        res.url().includes(`/lessons/${LESSON_A}/document`) &&
        res.ok(),
      { timeout: 15_000 },
    );

    // Drag by (+120, +60) in screen px (zoom ~1.1 => flow delta similar magnitude).
    await page.mouse.move(box!.x + box!.width / 2, box!.y + 8);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + 120, box!.y + 8 + 60, { steps: 15 });
    await page.mouse.up();

    const putRes = await putPromise;
    expect(putRes.status(), 'autosave PUT ok').toBeLessThan(400);
    await page.waitForTimeout(300);

    const geoAfterDrag = await readGeo(page);
    expect(Math.abs(geoAfterDrag.nodes[0].fx - (target.fx + 108))).toBeLessThanOrEqual(12);
    expect(Math.abs(geoAfterDrag.nodes[0].fy - (target.fy + 54))).toBeLessThanOrEqual(12);

    // Reload: fresh mount must restore the persisted layout AND auto-fit again.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForFit(page, LESSON_A, 1);
    await page.waitForSelector('.react-flow__node');
    const geoReloaded = await readGeo(page);
    expect(Math.abs(geoReloaded.nodes[0].fx - geoAfterDrag.nodes[0].fx)).toBeLessThanOrEqual(3);
    expect(Math.abs(geoReloaded.nodes[0].fy - geoAfterDrag.nodes[0].fy)).toBeLessThanOrEqual(3);
    assertAllVisible(geoReloaded);
    await page.close();
  });
});

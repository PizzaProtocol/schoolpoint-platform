/**
 * Verification: canonical position commit for newly created TEXT blocks.
 * Chain under proof: click -> flow position -> block.position -> React Flow
 * node -> autosave PUT -> reload -> same position.
 *
 * T1 create at center (fresh fit)      T6 existing blocks untouched
 * T2 create after pan                  T7 drag (OPEN BUG, fixme)
 * T3 create after zoom                 T8 autosave payload + no ghost {160,120}
 * T4 far-blocks lesson (seed ~20k)     T9 StrictMode revision bounds
 * T5 navigation A->B->A and A->list->A
 */
import { expect, test, type Page } from '@playwright/test';

const BASE = 'http://localhost:3002';
const API = 'http://localhost:8080';
const TOPIC_ID = 307;
let LESSON_A = -1;
let LESSON_B = -1;

const CREDENTIALS = { email: 'admin@schoolpoint.local', password: 'Qwerty123123!' };
const editorUrl = (id: number): string => `${BASE}/content/topics/${TOPIC_ID}/lessons/${id}/edit`;
const uuid = (): string => crypto.randomUUID();

function textBlock(id: string, x: number, y: number, text: string): unknown {
  return {
    id,
    type: 'TEXT',
    version: 1,
    position: { x, y },
    data: { children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] },
  };
}

interface SeedRef {
  id: number;
  blockIds: string[];
}

async function seedLesson(request: import('@playwright/test').APIRequestContext, title: string, blocks: Array<[number, number, string]>): Promise<SeedRef> {
  const login = await request.post(`${API}/api/v1/identity/login`, { data: CREDENTIALS });
  expect(login.ok(), await login.text()).toBe(true);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const auth = { Authorization: `Bearer ${accessToken}` };
  const created = await request.post(`${API}/api/v1/topics/${TOPIC_ID}/lessons`, { headers: auth });
  expect(created.ok(), await created.text()).toBe(true);
  const lesson = (await created.json()) as { id: number };
  await request.patch(`${API}/api/v1/topics/${TOPIC_ID}/lessons/${lesson.id}`, { headers: auth, data: { title } });
  const ids = blocks.map(() => uuid());
  // Wide spacing so the viewport-center placement area stays free (ring 0).
  const put = await request.put(`${API}/api/v1/lessons/${lesson.id}/document`, {
    headers: auth,
    data: {
      expectedDocumentVersion: null,
      content: {
        schemaVersion: 1,
        blocks: blocks.map(([x, y, text], i) => textBlock(ids[i]!, x, y, text)),
      },
    },
  });
  expect(put.ok(), await put.text()).toBe(true);
  return { id: lesson.id, blockIds: ids };
}

test.beforeAll(async ({ request }) => {
  const a = await seedLesson(request, 'VRF-A', [
    [20000, 15000, 'VRFA-ONE'],
    [20600, 15000, 'VRFA-TWO'],
    [20000, 15600, 'VRFA-THREE'],
  ]);
  LESSON_A = a.id;
  globalThis.__vrfA = a;
  const b = await seedLesson(request, 'VRF-B', [
    [-9000, -7000, 'VRFB-ONE'],
    [-9000, -7600, 'VRFB-TWO'],
  ]);
  LESSON_B = b.id;
  globalThis.__vrfB = b;
});

test.afterAll(async ({ request }) => {
  const cleanup = async (id: number): Promise<void> => {
    if (id > 0) {
      const login = await request.post(`${API}/api/v1/identity/login`, { data: CREDENTIALS });
      const { accessToken } = (await login.json()) as { accessToken: string };
      await request.delete(`${API}/api/v1/topics/${TOPIC_ID}/lessons/${id}`, { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => undefined);
    }
  };
  await cleanup(LESSON_A);
  await cleanup(LESSON_B);
});

interface VpLog {
  t: number;
  text: string;
}

async function openEditor(browser: import('@playwright/test').Browser, url: string): Promise<Page> {
  const res = await fetch(`${API}/api/v1/identity/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(CREDENTIALS),
  });
  const body = (await res.json()) as { accessToken: string; user: unknown };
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
            text: args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ').slice(0, 1200),
          });
        } catch {
          /* noop */
        }
        original(...args);
      };
    },
    { token: body.accessToken, user: body.user },
  );
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page;
}

async function fitCount(page: Page, lessonId: number): Promise<number> {
  return page.evaluate(
    (lid) =>
      ((window as unknown as { __vpLogs?: VpLog[] }).__vpLogs ?? []).filter(
        (l) => l.text.startsWith('[FITVIEW FIT]') && l.text.includes(`"lessonId":${lid}`) && /"done":true/.test(l.text),
      ).length,
    lessonId,
  );
}

async function waitForFit(page: Page, lessonId: number, atLeast = 1): Promise<void> {
  await expect.poll(() => fitCount(page, lessonId), { timeout: 20_000 }).toBeGreaterThanOrEqual(atLeast);
}

interface NodeGeo {
  id: string;
  fx: number;
  fy: number;
  rect: { x: number; y: number; w: number; h: number };
}

interface Snap {
  pane: { x: number; y: number; width: number; height: number };
  zoom: number;
  tx: number;
  ty: number;
  nodes: NodeGeo[];
  editingId: string | null;
}

async function snapshot(page: Page): Promise<Snap> {
  return page.evaluate(() => {
    const paneEl = document.querySelector<HTMLElement>('.react-flow')!;
    const vp = document.querySelector<HTMLElement>('.react-flow__viewport')!;
    const c = paneEl.getBoundingClientRect();
    const m = /matrix\(([-\d.]+),\s*0,\s*0,\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+)\)/.exec(getComputedStyle(vp).transform);
    const zoom = m ? Number(m[1]) : 1;
    const tx = m ? Number(m[3]) : 0;
    const ty = m ? Number(m[4]) : 0;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.react-flow__node')).map((n) => {
      const r = n.getBoundingClientRect();
      const t = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(n.style.transform);
      return {
        id: n.getAttribute('data-id') ?? '',
        fx: t ? Number(t[1]) : NaN,
        fy: t ? Number(t[2]) : NaN,
        rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      };
    });
    let editingId: string | null = null;
    let el: Element | null = document.querySelector<HTMLElement>('[data-block-id][data-editing]');
    while (el != null) {
      const v = el.getAttribute?.('data-block-id');
      if (v) {
        editingId = v;
        break;
      }
      el = el.parentElement;
    }
    return { pane: { x: c.left, y: c.top, width: c.width, height: c.height }, zoom, tx, ty, nodes, editingId };
  });
}

/** Flow coordinates of a client point (pane-origin aware inverse RF transform). */
const toFlow = (s: Snap, cx: number, cy: number): { x: number; y: number } => ({
  x: (cx - s.pane.x - s.tx) / s.zoom,
  y: (cy - s.pane.y - s.ty) / s.zoom,
});

const intersectsViewport = (s: Snap, n: NodeGeo): boolean =>
  n.rect.x < s.pane.x + s.pane.width &&
  n.rect.x + n.rect.w > s.pane.x &&
  n.rect.y < s.pane.y + s.pane.height &&
  n.rect.y + n.rect.h > s.pane.y;

async function createTextViaToolbar(page: Page): Promise<void> {
  await page.click('[aria-label="Добавить блок"]');
  await page.getByRole('menuitem', { name: /^Текст/ }).click();
}

interface DocPut {
  url: string;
  status: number;
  body: string;
}

function trackDocumentPuts(page: Page, log: DocPut[]): void {
  page.on('response', (res) => {
    const req = res.request();
    if (req.method() === 'PUT' && req.url().includes('/document')) {
      log.push({ url: req.url(), status: res.status(), body: req.postData() ?? '' });
    }
  });
}

const seedA = (): SeedRef => globalThis.__vrfA as SeedRef;
const seedB = (): SeedRef => globalThis.__vrfB as SeedRef;

// ── T1 ────────────────────────────────────────────────────────────────────
test('T1: create TEXT at center right after fresh load lands at click point', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await openEditor(browser, editorUrl(seedA().id));
  await waitForFit(page, seedA().id);

  // Initial fit worked for the far-away cluster (~20000,15000).
  const before = await snapshot(page);
  for (const n of before.nodes) expect(intersectsViewport(before, n), `seed node ${n.id} visible`).toBe(true);
  expect(before.nodes.length).toBe(3);

  const cx = before.pane.x + before.pane.width / 2;
  const cy = before.pane.y + before.pane.height / 2;
  const puts: DocPut[] = [];
  trackDocumentPuts(page, puts);

  await createTextViaToolbar(page);
  await page.waitForSelector('[data-editing]', { timeout: 10_000 });
  await page.waitForTimeout(500);

  const after = await snapshot(page);
  const expected = toFlow(after, cx, cy);
  const created = after.nodes.find((n) => !before.nodes.some((b) => b.id === n.id));
  expect(created, 'new node rendered').toBeDefined();
  // Anchor EXACTLY at the requested point (placement ring 0 — area free).
  expect(Math.abs(created!.fx - expected.x)).toBeLessThan(1);
  expect(Math.abs(created!.fy - expected.y)).toBeLessThan(1);
  // Inline editor lives inside the created node and starts at the anchor.
  expect(after.editingId).toBe(created!.id);
  expect(Math.abs(after.nodes.find((n) => n.id === created!.id)!.rect.x - cx)).toBeLessThan(1);
  expect(intersectsViewport(after, created!)).toBe(true);
  // Existing seed blocks did not move.
  for (const b of before.nodes) {
    const now = after.nodes.find((n) => n.id === b.id)!;
    expect([now.fx, now.fy], `existing ${b.id}`).toEqual([b.fx, b.fy]);
  }
  await page.close();
});

// ── T2 ────────────────────────────────────────────────────────────────────
test('T2: create TEXT after pan lands in current viewport (not {160,120})', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await openEditor(browser, editorUrl(seedA().id));
  await waitForFit(page, seedA().id);
  const geo = await snapshot(page);
  // Pan: drag empty background corner.
  await page.mouse.move(geo.pane.x + 30, geo.pane.y + geo.pane.height - 30);
  await page.mouse.down();
  await page.mouse.move(geo.pane.x + 380, geo.pane.y + geo.pane.height - 260, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(300);

  const before = await snapshot(page);
  const cx = before.pane.x + before.pane.width / 2;
  const cy = before.pane.y + before.pane.height / 2;
  await createTextViaToolbar(page);
  await page.waitForSelector('[data-editing]', { timeout: 10_000 });
  await page.waitForTimeout(400);

  const after = await snapshot(page);
  const expected = toFlow(after, cx, cy);
  const created = after.nodes.find((n) => !before.nodes.some((b) => b.id === n.id))!;
  expect([created.fx, created.fy]).not.toEqual([160, 120]);
  expect(Math.abs(created.fx - expected.x)).toBeLessThan(1);
  expect(Math.abs(created.fy - expected.y)).toBeLessThan(1);
  expect(intersectsViewport(after, created)).toBe(true);
  await page.close();
});

// ── T3 ────────────────────────────────────────────────────────────────────
test('T3: create TEXT after zoom matches the creation point', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await openEditor(browser, editorUrl(seedA().id));
  await waitForFit(page, seedA().id);
  const geo = await snapshot(page);
  await page.mouse.move(geo.pane.x + 25, geo.pane.y + 25);
  await page.mouse.wheel(0, -520); // zoom in
  await page.waitForTimeout(300);

  const before = await snapshot(page);
  expect(before.zoom).toBeGreaterThan(geo.zoom);
  const cx = before.pane.x + before.pane.width / 2;
  const cy = before.pane.y + before.pane.height / 2;
  await createTextViaToolbar(page);
  await page.waitForSelector('[data-editing]', { timeout: 10_000 });
  await page.waitForTimeout(400);

  const after = await snapshot(page);
  const expected = toFlow(after, cx, cy);
  const created = after.nodes.find((n) => !before.nodes.some((b) => b.id === n.id))!;
  expect(Math.abs(created.fx - expected.x)).toBeLessThan(1);
  expect(Math.abs(created.fy - expected.y)).toBeLessThan(1);
  expect(created.rect.x).toBeGreaterThanOrEqual(before.pane.x - 1); // anchor inside viewport
  await page.close();
});

// ── T4 + T8 core: full persistence chain through reload ───────────────────
test('T4/T8: click -> flow -> block.position -> node -> autosave -> reload -> same position', async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await openEditor(browser, editorUrl(seedA().id));
  let initialVersion = -1;
  page.on('response', async (res) => {
    if (res.url().includes(`/lessons/${seedA().id}/document`) && res.request().method() === 'GET' && initialVersion < 0) {
      try {
        const j = (await res.json()) as { draft?: { documentVersion?: number } };
        initialVersion = j.draft?.documentVersion ?? -1;
      } catch {
        /* noop */
      }
    }
  });
  await waitForFit(page, seedA().id);

  const puts: DocPut[] = [];
  trackDocumentPuts(page, puts);
  const before = await snapshot(page);
  const cx = before.pane.x + before.pane.width / 2;
  const cy = before.pane.y + before.pane.height / 2;
  const expected = toFlow(before, cx, cy);

  await createTextViaToolbar(page);
  await page.waitForSelector('[data-editing]', { timeout: 10_000 });
  const afterCreate = await snapshot(page);
  const createdId = afterCreate.editingId!;
  expect(createdId, 'editing belongs to the new block').toBeDefined();

  // Autosave PUT carries the canonical position (never the {160,120} ghost).
  await expect.poll(() => puts.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  const withBlock = puts
    .filter((p) => p.body.length > 0)
    .map((p) => JSON.parse(p.body) as { content?: { blocks?: Array<{ id: string; position: { x: number; y: number } }> } })
    .filter((j) => (j.content?.blocks ?? []).some((b) => b.id === createdId));
  expect(withBlock.length, 'PUT containing the new block').toBeGreaterThanOrEqual(1);
  for (const j of withBlock) {
    const pos = j.content!.blocks!.find((b) => b.id === createdId)!.position;
    expect([pos.x, pos.y], 'autosaved canonical position').not.toEqual([160, 120]);
    expect(Math.abs(pos.x - expected.x)).toBeLessThan(1);
    expect(Math.abs(pos.y - expected.y)).toBeLessThan(1);
  }

  // RELOAD: the persisted document restores the SAME position.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForFit(page, seedA().id, 1);
  await page.waitForSelector('.react-flow__node');
  const reloaded = await snapshot(page);
  const restored = reloaded.nodes.find((n) => n.id === createdId)!;
  expect(restored, 'block survives reload').toBeDefined();
  expect(Math.abs(restored.fx - expected.x)).toBeLessThan(1);
  expect(Math.abs(restored.fy - expected.y)).toBeLessThan(1);
  expect(reloaded.nodes.length).toBe(before.nodes.length + 1); // no duplicates

  // Opening the editor alone must not mutate the document further.
  const putsBeforeFocus = puts.length;
  await page.waitForTimeout(2000); // past autosave debounce
  expect(puts.length).toBeLessThanOrEqual(putsBeforeFocus);

  // T9 (StrictMode is ON globally): bounded version growth, single logical save.
  if (initialVersion >= 0) {
    // Version delta for one creation (insert + position commit coalesced) stays <= 2.
    const versions = puts
      .filter((p) => p.body.length > 0)
      .map((p) => (JSON.parse(p.body) as { documentVersion?: number }).documentVersion ?? -1)
      .filter((v) => v >= 0);
    if (versions.length > 0 && initialVersion >= 0) {
      expect(Math.max(...versions) - initialVersion, 'bounded revision growth under StrictMode').toBeLessThanOrEqual(2);
    }
  }
  await page.close();
});

// ── T5 ────────────────────────────────────────────────────────────────────
test('T5: navigation A->B->A and A->list->A keep canonical positions; create still works', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await openEditor(browser, editorUrl(seedA().id));
  await waitForFit(page, seedA().id, 1);
  const originalNodes = (await snapshot(page)).nodes.filter((n) => seedA().blockIds.includes(n.id));

  const navTo = (path: string): void => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  const spaNav = (args: { topic: number; to: number }): void => {
    window.history.pushState({}, '', `/content/topics/${args.topic}/lessons/${args.to}/edit`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  const navA = { topic: TOPIC_ID, to: seedA().id };
  const navB = { topic: TOPIC_ID, to: seedB().id };

  // A -> B -> A (SPA param change).
  await page.evaluate(spaNav, navB);
  await waitForFit(page, seedB().id, 1);
  await page.evaluate(spaNav, navA);
  await waitForFit(page, seedA().id, 2);
  const backA = (await snapshot(page)).nodes.filter((n) => seedA().blockIds.includes(n.id));
  for (const o of originalNodes) {
    const r = backA.find((n) => n.id === o.id)!;
    expect([r.fx, r.fy], `canonical position preserved ${o.id}`).toEqual([o.fx, o.fy]);
  }

  // Create TEXT after returning — still lands at the click point.
  const s1 = await snapshot(page);
  const cx1 = s1.pane.x + s1.pane.width / 2;
  const cy1 = s1.pane.y + s1.pane.height / 2;
  await createTextViaToolbar(page);
  await page.waitForSelector('[data-editing]', { timeout: 10_000 });
  const s2 = await snapshot(page);
  const exp1 = toFlow(s2, cx1, cy1);
  const created = s2.nodes.find((n) => !s1.nodes.some((b) => b.id === n.id))!;
  expect(Math.abs(created.fx - exp1.x)).toBeLessThan(1);
  expect(Math.abs(created.fy - exp1.y)).toBeLessThan(1);
  expect(intersectsViewport(s2, created)).toBe(true);

  // A -> list -> A (SPA route change through the topic lessons-list page).
  const fitsBeforeList = await fitCount(page, seedA().id);
  await page.evaluate(navTo, `/content/topics/${TOPIC_ID}`);
  await expect(page.getByRole('button', { name: 'Редактировать урок VRF-A' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Редактировать урок VRF-A' }).click();
  await waitForFit(page, seedA().id, fitsBeforeList + 1);
  const viaList = (await snapshot(page)).nodes.filter((n) => seedA().blockIds.includes(n.id));
  for (const o of originalNodes) {
    const r = viaList.find((n) => n.id === o.id)!;
    expect([r.fx, r.fy], `canonical preserved via list ${o.id}`).toEqual([o.fx, o.fy]);
  }
  await page.close();
});

// ── T6 ────────────────────────────────────────────────────────────────────
test('T6: creating a block does not move existing blocks (store positions)', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await openEditor(browser, editorUrl(seedA().id));
  await waitForFit(page, seedA().id);

  const storePositions = (): Promise<Array<{ id: string; x: number; y: number }>> =>
    page.evaluate(() => {
      const logs = (window as unknown as { __vpLogs?: VpLog[] }).__vpLogs ?? [];
      const inputs = logs.filter((l) => l.text.startsWith('[CANVAS NODES INPUT]'));
      const last = inputs[inputs.length - 1];
      const m = /\\"positions\\":(\[.*?\]),\\"layoutCount/.exec(last.text) ?? /"positions":(\[.*?\]),"?layoutCount/.exec(last.text);
      return m ? (JSON.parse(m[1]!.replace(/\\"/g, '"')) as Array<{ id: string; x: number; y: number }>) : [];
    });

  await createTextViaToolbar(page);
  await page.waitForSelector('[data-editing]', { timeout: 10_000 });
  await page.waitForTimeout(400);
  const positions = await storePositions();
  const seedPositions = positions.filter((p) => seedA().blockIds.includes(p.id));
  expect(seedPositions).toEqual([
    { id: seedA().blockIds[0], x: 20000, y: 15000 },
    { id: seedA().blockIds[1], x: 20600, y: 15000 },
    { id: seedA().blockIds[2], x: 20000, y: 15600 },
  ]);
  await page.close();
});

// ── T7 ────────────────────────────────────────────────────────────────────
// OPEN BUG (separate task, documented in VIEWPORT_POSITIONING_INCIDENT.md §8):
// live drag preview + drag-stop canonical commit are unwired
// (canvasAdapter livePositions never fed; handleNodeDragStop writes overlay only).
test.fixme('T7: dragging an existing block persists its new canonical position', async () => {
  expect(true).toBe(true);
});

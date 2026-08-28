import { test, expect, type Page, type APIRequestContext } from '@playwright/test';

/**
 * TEMPORARY DIAGNOSTIC — VIEWPORT POSITION AUDIT (no app-code changes).
 *
 * Reproduces the reported defect on the REAL route against the running
 * dev server (:3002) + backend (:8080):
 *   "content exists but the blocks are outside the visible canvas area".
 *
 * Two lessons are seeded via API with TEXT blocks at FAR APART positions so
 * it is unambiguous WHICH lesson's content is on screen:
 *   VP-AUDIT-A: blocks near (3000, 2400)   — bottom-right quadrant
 *   VP-AUDIT-B: blocks near (-2200, -1800) — top-left quadrant
 *
 * Scenarios (user's ШАГ 5):
 *   A : cold load of lesson A (fresh page.goto)
 *   F5: page.reload() of lesson A
 *   B : editor A → lessons list (SPA) → editor A (SPA remount)
 *   C : editor A → list → editor B → list → editor A, plus a DIRECT
 *       edit→edit param change (history.pushState + popstate) which keeps
 *       LessonEditorPage MOUNTED while lessonId changes.
 *
 * For every scenario the spec dumps:
 *   - the app's own console sequence ([FITVIEW …], [RF VIEWPORT AUDIT], …)
 *     captured verbatim (full JSON, no truncation);
 *   - a final DOM audit: viewport transform, canvas rect, per-node screen +
 *     flow coordinates and whether the node rect intersects the canvas.
 */

const CREDENTIALS = { identifier: 'admin@schoolpoint.local', password: 'Qwerty123123!' } as const;
const TOPIC_ID = 307; // pgs 1697 → «Сложение и вычитание чисел в пределах 20»

interface SeededLesson {
  id: number;
  title: string;
  blockIds: string[];
}

function uuid(): string {
  return crypto.randomUUID();
}

function textBlock(id: string, x: number, y: number, text: string): unknown {
  return {
    id,
    type: 'TEXT',
    version: 1,
    position: { x, y },
    data: {
      children: [{ type: 'paragraph', children: [{ type: 'text', text }] }],
    },
  };
}

async function login(request: APIRequestContext): Promise<{ token: string; user: unknown }> {
  const res = await request.post('/api/v1/identity/login', { data: CREDENTIALS });
  expect(res.ok(), `login failed: ${res.status()} ${await res.text()}`).toBe(true);
  const body = (await res.json()) as { accessToken: string; user: unknown };
  return { token: body.accessToken, user: body.user };
}

async function seedSession(page: Page, session: { token: string; user: unknown }): Promise<void> {
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
    },
    { token: session.token, user: session.user },
  );
}

/** Full-fidelity console.log capture inside the page (survives nothing —
 *  harvested per document by the test before the next navigation). */
async function installLogCapture(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __vpLogs?: Array<{ t: number; text: string }> };
    w.__vpLogs = [];
    const original = console.log.bind(console);
    console.log = (...args: unknown[]) => {
      try {
        const text = args
          .map((a) => (typeof a === 'string' ? a : JSON.stringify(a)))
          .join(' ');
        w.__vpLogs!.push({ t: Math.round(performance.now()), text: text.slice(0, 4000) });
      } catch {
        /* formatting must never break the app */
      }
      original(...args);
    };
  });
}

const INTERESTING =
  /^\[(FITVIEW|LESSON|DOCUMENT|HYDRATION|RESET|CANVAS NODES|RF FINAL NODES|RF VIEWPORT AUDIT|RF DOM CONTAINER|CANVAS CONTAINER RESIZE)/;

async function harvestLogs(page: Page, label: string, offsetRef: { value: number }): Promise<void> {
  const chunk = await page.evaluate(() => {
    const w = window as unknown as { __vpLogs?: Array<{ t: number; text: string }> };
    return w.__vpLogs ?? [];
  });
  const lines = chunk.slice(offsetRef.value);
  offsetRef.value = chunk.length;
  console.log(`\n########## APP LOGS [${label}] (${lines.length} lines) ##########`);
  for (const line of lines) {
    if (INTERESTING.test(line.text)) {
      console.log(`+${line.t}ms ${line.text}`);
    }
  }
  const suppressed = lines.filter((l) => !INTERESTING.test(l.text)).length;
  if (suppressed > 0) console.log(`  …(${suppressed} non-audit log lines suppressed)`);
}

interface AuditResult {
  path: string;
  transform: string | null;
  parsedTransform: { tx: number; ty: number; zoom: number };
  canvasRect: { x: number; y: number; w: number; h: number } | null;
  nodeCount: number;
  visibleCount: number;
  nodes: Array<{
    id: string | null;
    text: string;
    screen: { x: number; y: number; w: number; h: number };
    flow: { x: number; y: number };
    visibleInCanvas: boolean;
  }>;
}

async function auditViewport(page: Page, label: string): Promise<AuditResult> {
  const result = await page.evaluate(() => {
    const vp = document.querySelector<HTMLElement>('.react-flow__viewport');
    const rf = document.querySelector<HTMLElement>('.react-flow');
    const rfRect = rf?.getBoundingClientRect() ?? null;
    const transform = vp?.style.transform ?? null;

    let tx = 0;
    let ty = 0;
    let zoom = 1;
    if (transform != null) {
      const nums = transform.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      if (nums.length >= 2) {
        tx = nums[0]!;
        ty = nums[1]!;
      }
      if (nums.length >= 3) zoom = nums[2]!;
    }

    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.react-flow__node')).map(
      (el) => {
        const r = el.getBoundingClientRect();
        const visible =
          rfRect != null &&
          r.left < rfRect.right &&
          r.right > rfRect.left &&
          r.top < rfRect.bottom &&
          r.bottom > rfRect.top;
        return {
          id: el.getAttribute('data-id'),
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 20),
          screen: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
          flow: {
            x: Math.round((r.x - (rfRect?.x ?? 0) - tx) / (zoom || 1)),
            y: Math.round((r.y - (rfRect?.y ?? 0) - ty) / (zoom || 1)),
          },
          visibleInCanvas: visible,
        };
      },
    );

    return {
      path: location.pathname,
      transform,
      parsedTransform: { tx: Math.round(tx), ty: Math.round(ty), zoom: Math.round(zoom * 1000) / 1000 },
      canvasRect: rfRect
        ? { x: Math.round(rfRect.x), y: Math.round(rfRect.y), w: Math.round(rfRect.width), h: Math.round(rfRect.height) }
        : null,
      nodeCount: nodes.length,
      visibleCount: nodes.filter((n) => n.visibleInCanvas).length,
      nodes,
    } satisfies AuditResult & Record<string, unknown> as AuditResult;
  });

  console.log(`\n===== DOM AUDIT [${label}] =====`);
  console.log(`path:      ${result.path}`);
  console.log(`transform: ${result.transform}`);
  console.log(`parsed:    translate(${result.parsedTransform.tx}, ${result.parsedTransform.ty}) scale(${result.parsedTransform.zoom})`);
  console.log(`canvas:    ${JSON.stringify(result.canvasRect)}`);
  console.log(
    `nodes:     ${result.nodeCount} rendered, ${result.visibleCount} intersect canvas`,
  );
  for (const n of result.nodes) {
    console.log(
      `  node ${n.id} "${n.text}" flow=${JSON.stringify(n.flow)} screen=${JSON.stringify(n.screen)} visible=${n.visibleInCanvas}`,
    );
  }
  return result;
}

/** Wait until the editor surface is up and RF finished its load-time churn. */
async function waitEditorSettled(page: Page): Promise<void> {
  await expect(page.locator('.react-flow')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2_500);
}

async function gotoEditor(page: Page, lessonId: number): Promise<void> {
  await page.goto(`/content/topics/${TOPIC_ID}/lessons/${lessonId}/edit`);
  await waitEditorSettled(page);
}

/** Editor → «Назад к уроку» → lessons list (SPA navigation). */
async function backToList(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Назад к уроку' }).click();
  await expect(page.getByRole('button', { name: /^Редактировать урок / }).first()).toBeVisible({
    timeout: 10_000,
  });
}

/** Lessons list → editor (SPA navigation). */
async function openEditorFromList(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: `Редактировать урок ${title}` }).click();
  await waitEditorSettled(page);
}

test.describe('VIEWPORT POSITION AUDIT (real route)', () => {
  test('A / F5 / B / C viewport ownership sequences', async ({ page, request }) => {
    test.setTimeout(180_000);

    const session = await login(request);

    // ── Seed lesson A: 3 TEXT blocks near (3000, 2400) ──
    const idsA = [uuid(), uuid(), uuid()];
    const resA = await request.post(`/api/v1/topics/${TOPIC_ID}/lessons`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(resA.ok(), await resA.text()).toBe(true);
    const lessonA = (await resA.json()) as { id: number };
    await request.patch(`/api/v1/topics/${TOPIC_ID}/lessons/${lessonA.id}`, {
      headers: { Authorization: `Bearer ${session.token}` },
      data: { title: 'VP-AUDIT-A' },
    });
    const putA = await request.put(`/api/v1/lessons/${lessonA.id}/document`, {
      headers: { Authorization: `Bearer ${session.token}` },
      data: {
        expectedDocumentVersion: null,
        content: {
          schemaVersion: 1,
          blocks: [
            textBlock(idsA[0]!, 3000, 2400, 'VPA-ONE'),
            textBlock(idsA[1]!, 3300, 2600, 'VPA-TWO'),
            textBlock(idsA[2]!, 3050, 2800, 'VPA-THREE'),
          ],
        },
      },
    });
    expect(putA.ok(), await putA.text()).toBe(true);

    // ── Seed lesson B: 2 TEXT blocks near (-2200, -1800) ──
    const idsB = [uuid(), uuid()];
    const resB = await request.post(`/api/v1/topics/${TOPIC_ID}/lessons`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(resB.ok(), await resB.text()).toBe(true);
    const lessonB = (await resB.json()) as { id: number };
    await request.patch(`/api/v1/topics/${TOPIC_ID}/lessons/${lessonB.id}`, {
      headers: { Authorization: `Bearer ${session.token}` },
      data: { title: 'VP-AUDIT-B' },
    });
    const putB = await request.put(`/api/v1/lessons/${lessonB.id}/document`, {
      headers: { Authorization: `Bearer ${session.token}` },
      data: {
        expectedDocumentVersion: null,
        content: {
          schemaVersion: 1,
          blocks: [
            textBlock(idsB[0]!, -2200, -1800, 'VPB-ONE'),
            textBlock(idsB[1]!, -2500, -1600, 'VPB-TWO'),
          ],
        },
      },
    });
    expect(putB.ok(), await putB.text()).toBe(true);

    console.log('\nSEEDED LESSONS (keep for manual repro):');
    console.log(`  A: id=${lessonA.id} route=/content/topics/${TOPIC_ID}/lessons/${lessonA.id}/edit blocks@~(3000,2400)`);
    console.log(`  B: id=${lessonB.id} route=/content/topics/${TOPIC_ID}/lessons/${lessonB.id}/edit blocks@~(-2200,-1800)`);

    await installLogCapture(page);
    await seedSession(page, session);

    const offset = { value: 0 };

    // ── SCENARIO A: cold load of lesson A ──
    console.log('\n>>>>>>>>>> SCENARIO A: cold load lesson A <<<<<<<<<<');
    await gotoEditor(page, lessonA.id);
    await auditViewport(page, 'A cold load');
    await harvestLogs(page, 'A cold load', offset);

    // ── SCENARIO F5: reload lesson A ──
    console.log('\n>>>>>>>>>> SCENARIO F5: reload lesson A <<<<<<<<<<');
    await page.reload();
    await waitEditorSettled(page);
    await auditViewport(page, 'F5 reload');
    await harvestLogs(page, 'F5 reload', offset);

    // ── SCENARIO B: editor A → list → editor A (SPA remount) ──
    console.log('\n>>>>>>>>>> SCENARIO B: A -> list -> A <<<<<<<<<<');
    await harvestLogs(page, 'B pre-nav (residual)', offset);
    await backToList(page);
    await openEditorFromList(page, 'VP-AUDIT-A');
    await auditViewport(page, 'B remount A');
    await harvestLogs(page, 'B remount A', offset);

    // ── SCENARIO C1: editor A → list → editor B ──
    console.log('\n>>>>>>>>>> SCENARIO C1: A -> list -> B <<<<<<<<<<');
    await harvestLogs(page, 'C1 pre-nav (residual)', offset);
    await backToList(page);
    await openEditorFromList(page, 'VP-AUDIT-B');
    await auditViewport(page, 'C1 editor B');
    await harvestLogs(page, 'C1 editor B', offset);

    // ── SCENARIO C2: DIRECT edit→edit (LessonEditorPage STAYS mounted) ──
    console.log('\n>>>>>>>>>> SCENARIO C2: direct B -> A (pushState+popstate) <<<<<<<<<<');
    const target = `/content/topics/${TOPIC_ID}/lessons/${lessonA.id}/edit`;
    await page.evaluate((path) => {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, target);
    await page.waitForTimeout(2_500);
    const pathNow = await page.evaluate(() => location.pathname);
    console.log(`C2 pathname after popstate: ${pathNow} (expected ${target})`);
    await auditViewport(page, 'C2 direct B->A');
    await harvestLogs(page, 'C2 direct B->A', offset);
    if (pathNow === target) {
      await backToList(page);
    }

    // ── SCENARIO C3: editor A → list → editor A once more (post-C state) ──
    console.log('\n>>>>>>>>>> SCENARIO C3: list -> A (final sanity) <<<<<<<<<<');
    await openEditorFromList(page, 'VP-AUDIT-A');
    await auditViewport(page, 'C3 final A');
    await harvestLogs(page, 'C3 final A', offset);
  });
});

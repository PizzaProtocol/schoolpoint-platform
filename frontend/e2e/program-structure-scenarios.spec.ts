import { test, expect, type Page, type APIRequestContext } from '@playwright/test';

const BASE_URL = 'http://localhost:3002';
const API_URL = 'http://localhost:8080';
const CREDENTIALS = { identifier: 'admin_platform', password: 'Qwerty789789!' };

let adminToken = '';
let adminUser: Record<string, unknown> = {};
let programId = 0; // P1: multi-grade (1,2,3; grade 3 empty)
let emptyProgramId = 0; // P2: no grades
const createdPrograms: number[] = [];
let activeSubjects: Array<{ id: number; name: string }> = [];
let s1Name = '';
let s2Name = '';
let s3Name = '';
let gradeHeaders: Record<string, string> = {};
let draftId = 0;

async function apiLogin(request: APIRequestContext) {
  const resp = await request.post(`${API_URL}/api/v1/auth/login`, { data: CREDENTIALS });
  expect(resp.ok()).toBeTruthy();
  const body = (await resp.json()) as { accessToken: string; user: Record<string, unknown> };
  adminToken = body.accessToken;
  adminUser = body.user;
}

async function loginViaApi(page: Page) {
  await page.goto(`${BASE_URL}/login`);
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
    },
    { token: adminToken, user: adminUser },
  );
}

test.beforeAll(async ({ request }) => {
  await apiLogin(request);
  const headers = { Authorization: `Bearer ${adminToken}` };

  const catalogResp = await request.get(`${API_URL}/api/v1/subjects`, { headers });
  expect(catalogResp.ok()).toBeTruthy();
  const catalogBody = (await catalogResp.json()) as Record<string, unknown>;
  const catalog = (Array.isArray(catalogBody) ? catalogBody : catalogBody.content) as Array<Record<string, unknown>>;
  activeSubjects = catalog
    .filter((s) => s.active === true)
    .map((s) => ({ id: Number(s.id), name: String(s.name) }));
  s1Name = activeSubjects[0].name;
  s2Name = activeSubjects[1].name;
  s3Name = activeSubjects[2].name;

  const ts = Date.now();

  const p1Resp = await request.post(`${API_URL}/api/v1/programs`, {
    headers,
    data: {
      educationSystemId: 1,
      title: `E2E Structure ${ts}`,
      code: `e2e-structure-${ts}`,
    },
  });
  expect([200, 201]).toContain(p1Resp.status());
  programId = (await p1Resp.json()).id;
  createdPrograms.push(programId);

  for (const gradeLevelId of [1, 2, 3]) {
    const r = await request.post(`${API_URL}/api/v1/programs/${programId}/grades`, {
      headers,
      data: { gradeLevelId },
    });
    expect(r.status()).toBe(201);
  }

  const add1 = await request.post(`${API_URL}/api/v1/programs/${programId}/grades/1/subjects`, {
    headers,
    data: { subjectId: activeSubjects[0].id },
  });
  const add2 = await request.post(`${API_URL}/api/v1/programs/${programId}/grades/2/subjects`, {
    headers,
    data: { subjectId: activeSubjects[1].id },
  });
  expect(add1.status()).toBe(201);
  expect(add2.status()).toBe(201);

  const structure = await (
    await request.get(`${API_URL}/api/v1/programs/${programId}/structure`, { headers })
  ).json();
  for (const g of structure.grades as Array<{ gradeLevel: number; gradeLevelName: string }>) {
    gradeHeaders[String(g.gradeLevel)] = `${g.gradeLevel} класс — ${g.gradeLevelName}`;
  }

  const p2Resp = await request.post(`${API_URL}/api/v1/programs`, {
    headers,
    data: {
      educationSystemId: 1,
      title: `E2E Empty ${ts}`,
      code: `e2e-empty-${ts}`,
    },
  });
  expect([200, 201]).toContain(p2Resp.status());
  emptyProgramId = (await p2Resp.json()).id;
  createdPrograms.push(emptyProgramId);
});

test.afterAll(async ({ request }) => {
  const headers = { Authorization: `Bearer ${adminToken}` };
  for (const id of createdPrograms) {
    try {
      const r = await request.delete(`${API_URL}/api/v1/programs/${id}`, { headers });
      // PUBLISHED programs reject DELETE (409) by design — cleaned via SQL after the run.
      console.log(`[teardown] delete program ${id}: ${r.status()}`);
    } catch (err) {
      console.log(`[teardown] delete program ${id} failed`, err);
    }
  }
});

async function openAddSubjectDialog(page: Page) {
  await page.getByRole('button', { name: 'Добавить предмет' }).first().click();
  await page.getByRole('dialog').waitFor({ state: 'visible' });
}

async function pickSubjectInDialog(page: Page, subjectName: string) {
  const input = page.getByRole('dialog').getByLabel('Предмет');
  await input.click();
  await page.getByRole('option', { name: subjectName }).click();
}

async function openStructure(page: Page, id: number) {
  await page.goto(`${BASE_URL}/admin/programs/${id}/structure`);
  await page
    .getByText('Классы программы')
    .or(page.getByText('Структура программы ещё не настроена'))
    .waitFor({ state: 'visible', timeout: 15000 });
}

async function navigateSidebarToSubjects(page: Page) {
  const nav = page.getByRole('navigation');
  let subjects = nav.getByText('Предметы', { exact: true });
  if ((await subjects.count()) === 0) {
    await nav.getByText('Справочники', { exact: true }).click();
    subjects = nav.getByText('Предметы', { exact: true });
    await subjects.waitFor({ state: 'visible', timeout: 5000 });
  }
  await subjects.click();
  await page.waitForURL('**/reference/subjects');
}

test.describe('Program structure scenarios 1-6 (multi-grade program)', () => {
  const pageErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    pageErrors.length = 0;
    page.on('pageerror', (err) => pageErrors.push(err.message));
  });

  test('scenario 1-5: auto-select, dialog, add subject, delete grade, publish refetch', async ({ page }) => {
    await loginViaApi(page);
    await openStructure(page, programId);

    // ── Scenario 1: first grade auto-selected on multi-grade load ──
    await expect(page.getByText(gradeHeaders['1'])).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(s1Name)).toBeVisible();
    expect(pageErrors).toEqual([]);

    // ── Scenario 2: dialog opens with correct grade; catalog offered ──
    await openAddSubjectDialog(page);
    await expect(page.getByRole('dialog').getByText('Добавить предмет — 1 класс')).toBeVisible();
    await page.getByRole('dialog').getByLabel('Предмет').click();
    await expect(page.getByRole('option', { name: s2Name })).toBeVisible();
    await expect(page.getByText('Все предметы уже добавлены')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();
    expect(pageErrors).toEqual([]);

    // ── Scenario 3: add subject → appears immediately, counter updates ──
    await openAddSubjectDialog(page);
    await pickSubjectInDialog(page, s2Name);
    await page.getByRole('dialog').getByRole('button', { name: 'Добавить' }).click();
    await expect(page.getByText('2 предметов')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(s2Name)).toBeVisible();

    // Subject disappears from the available list of the same grade
    await openAddSubjectDialog(page);
    await page.getByRole('dialog').getByLabel('Предмет').click();
    await expect(page.getByRole('option', { name: s2Name })).toHaveCount(0);
    await expect(page.getByRole('option', { name: s3Name })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();
    expect(pageErrors).toEqual([]);

    // ── Scenario 4: delete selected (empty) grade → next auto-selected ──
    await page.getByText('3 класс', { exact: true }).click();
    await expect(page.getByText('Для выбранного класса предметы не назначены')).toBeVisible();
    await page
      .locator('xpath=//*[normalize-space(.)="3 класс"]/ancestor::div[.//button][1]')
      .locator('button')
      .click();
    await expect(page.getByRole('dialog').getByText(/Удалить класс/)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();

    // Grade 3 gone; grade 1 auto-selected again; subjects intact
    await expect(page.getByText('3 класс', { exact: true })).toHaveCount(0, { timeout: 10000 });
    await expect(page.getByText(gradeHeaders['1'])).toBeVisible();
    await expect(page.getByText(s1Name)).toBeVisible();
    await expect(page.getByText(s2Name)).toBeVisible();
    expect(pageErrors).toEqual([]);

    // ── Scenario 5: publish (structure refetch) keeps manual selection ──
    await page.getByText('2 класс', { exact: true }).click();
    await expect(page.getByText(gradeHeaders['2'])).toBeVisible();

    await page.getByRole('button', { name: 'Опубликовать' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Опубликовать' }).click();
    await expect(page.getByText('Используется в учебном процессе', { exact: true })).toBeVisible({ timeout: 15000 });

    // Grade 2 must remain selected after the publish-triggered refetch
    await expect(page.getByText(gradeHeaders['2'])).toBeVisible();
    await expect(page.getByText(s2Name)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('scenario 6: working draft of a published program behaves like DRAFT', async ({ page }) => {
    await loginViaApi(page);
    await openStructure(page, programId);

    // P1 is now published → banner offers a working copy
    await page.getByRole('button', { name: 'Создать рабочий черновик' }).click();
    await page.waitForURL(new RegExp('/admin/programs/[0-9]+/structure'), { timeout: 15000 });

    const url = page.url();
    const match = url.match(/\/admin\/programs\/(\d+)\/structure/);
    expect(match).not.toBeNull();
    draftId = Number(match![1]);
    createdPrograms.push(draftId);

    // Draft is DRAFT → first grade auto-selected → structure editable
    await expect(page.getByText('Режим редактирования')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(gradeHeaders['1'])).toBeVisible();
    await expect(page.getByText('2 предметов')).toBeVisible();

    // Add subject works in the draft exactly like in a fresh DRAFT
    await openAddSubjectDialog(page);
    await expect(page.getByRole('dialog').getByText('Добавить предмет — 1 класс')).toBeVisible();
    await pickSubjectInDialog(page, s3Name);
    await page.getByRole('dialog').getByRole('button', { name: 'Добавить' }).click();
    await expect(page.getByText('3 предметов')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(s3Name)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Program structure scenario 7 (empty program)', () => {
  test('empty program → add grade auto-selects it → add subject immediately', async ({ page }) => {
    await loginViaApi(page);

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await openStructure(page, emptyProgramId);

    // Empty state, no grades, no sidebar
    await expect(page.getByText('Структура программы ещё не настроена')).toBeVisible({ timeout: 15000 });

    // Add first grade via dialog
    await page.getByRole('button', { name: 'Добавить класс' }).click();
    await page.getByRole('dialog').getByLabel('Класс').click();
    await page.getByRole('option', { name: '1 (1)', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Добавить' }).click();

    // Grade auto-selected after creation; panel shows empty-subjects state
    await expect(page.getByText(gradeHeaders['1'])).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Для выбранного класса предметы не назначены')).toBeVisible();

    // Add subject right away — dialog must know the grade
    await openAddSubjectDialog(page);
    await expect(page.getByRole('dialog').getByText('Добавить предмет — 1 класс')).toBeVisible();
    await pickSubjectInDialog(page, s1Name);
    await page.getByRole('dialog').getByRole('button', { name: 'Добавить' }).click();
    await expect(page.getByText('1 предметов')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(s1Name)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Program structure scenario 8 (catalog subject sync, no F5)', () => {
  test('subject created in catalog appears in AddSubjectDialog without page reload', async ({ page, request }) => {
    const headers = { Authorization: `Bearer ${adminToken}` };
    const ts = Date.now();
    const subjectName = `E2E Изо ${ts}`;

    const pResp = await request.post(`${API_URL}/api/v1/programs`, {
      headers,
      data: { educationSystemId: 1, title: `E2E Sync ${ts}`, code: `e2e-sync-${ts}` },
    });
    expect([200, 201]).toContain(pResp.status());
    const syncProgramId = (await pResp.json()).id;
    createdPrograms.push(syncProgramId);

    const gResp = await request.post(`${API_URL}/api/v1/programs/${syncProgramId}/grades`, {
      headers,
      data: { gradeLevelId: 1 },
    });
    expect(gResp.status()).toBe(201);

    await loginViaApi(page);

    // 1) Populate the AddSubjectDialog catalog cache BEFORE the new subject exists
    await openStructure(page, syncProgramId);
    await expect(page.getByText('Для выбранного класса предметы не назначены')).toBeVisible({ timeout: 10000 });
    await openAddSubjectDialog(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();

    // Count catalog list refetches (page=0&size=1000) to prove the invalidation-driven GET
    let catalogRefetches = 0;
    page.on('response', (r) => {
      if (r.url().includes('/api/v1/subjects?page=0&size=1000')) catalogRefetches++;
    });

    // 2) SPA-navigate to the catalog (NO full reload — React Query cache must survive)
    await navigateSidebarToSubjects(page);

    // 3) Create a brand-new subject via the catalog UI (useCreateSubject → invalidate ['subjects'])
    await page.getByRole('button', { name: 'Добавить предмет' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Название предмета').fill(subjectName);
    await dialog.getByLabel('Категория предмета').click();
    await page.getByRole('option').first().click();
    await dialog.getByLabel('Учебная область').click();
    await page.getByRole('option').first().click();
    await dialog.getByLabel('Порядок сортировки').fill('1');
    await dialog.getByRole('button', { name: 'Сохранить' }).click();
    await expect(page.getByText('Предмет успешно создан')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 4) SPA-navigate BACK (goBack keeps the in-memory cache intact)
    await page.goBack();
    await page.getByText('Классы программы').waitFor({ state: 'visible', timeout: 15000 });

    // 5) The dialog must now offer the new subject WITHOUT F5
    await openAddSubjectDialog(page);
    await page.getByRole('dialog').getByLabel('Предмет').click();
    await page.getByRole('option', { name: subjectName }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();

    // Proves a real GET refetch happened after the catalog mutation invalidated the shared key
    expect(catalogRefetches).toBeGreaterThan(0);

    // Best-effort cleanup of the catalog subject
    const searchResp = await request.get(
      `${API_URL}/api/v1/subjects?search=${encodeURIComponent(subjectName)}`,
      { headers },
    );
    const found = ((await searchResp.json()) as { content?: Array<{ id: number }> }).content ?? [];
    for (const s of found) {
      await request.delete(`${API_URL}/api/v1/subjects/${s.id}`, { headers }).catch(() => {});
    }
  });
});

import { test, expect, type Page } from '@playwright/test';

const BASE_URL = 'http://localhost:3002';
const API_URL = 'http://localhost:8080';

test.describe('Academic Context persistence via AcademicContextBar', () => {
  let putRequests: Array<{ url: string; payload: unknown }> = [];

  async function loginViaApi(page: Page) {
    const loginResp = await page.request.post(`${API_URL}/api/v1/auth/login`, {
      data: { identifier: 'content_manager', password: 'Qwerty123123!' },
      headers: { 'Content-Type': 'application/json' },
    });
    expect(loginResp.ok()).toBeTruthy();
    const loginData = await loginResp.json() as { accessToken: string; user: Record<string, unknown> };

    await page.goto(`${BASE_URL}/login`);
    await page.evaluate(({ token, user }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
      localStorage.setItem('sp.auth.user.v1', JSON.stringify(user));
    }, { token: loginData.accessToken, user: loginData.user });

    await page.goto(`${BASE_URL}/content`);
    await page.waitForURL(`${BASE_URL}/content`, { timeout: 15000 });
  }

  async function resetAcademicPreferences(page: Page) {
    const loginResp = await page.request.post(`${API_URL}/api/v1/auth/login`, {
      data: { identifier: 'content_manager', password: 'Qwerty123123!' },
      headers: { 'Content-Type': 'application/json' },
    });
    expect(loginResp.ok()).toBeTruthy();
    const { accessToken } = await loginResp.json() as { accessToken: string };

    const prefsResp = await page.request.get(`${API_URL}/api/v1/profile/preferences`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(prefsResp.ok()).toBeTruthy();
    const prefs = await prefsResp.json() as Record<string, unknown>;

    await page.request.put(`${API_URL}/api/v1/profile/preferences`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      data: {
        ...prefs,
        selectedEducationSystemId: null,
        selectedEducationSystemName: null,
        selectedProgramId: null,
        selectedProgramName: null,
        selectedSubjectId: null,
        selectedSubjectName: null,
        selectedGradeId: null,
        selectedGradeName: null,
      },
    });
  }

  async function clearAcademicContextStorage(page: Page) {
    await page.evaluate(() => {
      localStorage.removeItem('sp.academic.context.v1');
    });
  }

  function trackPutRequests(page: Page) {
    page.on('request', (request) => {
      if (request.method() === 'PUT' && request.url().includes('/api/v1/profile/preferences')) {
        putRequests.push({ url: request.url(), payload: request.postDataJSON() });
      }
    });
  }

  test('first Apply saves academic context to backend and restores after reload', async ({ page }) => {
    putRequests = [];
    trackPutRequests(page);

    await resetAcademicPreferences(page);
    await loginViaApi(page);
    await clearAcademicContextStorage(page);

    // Wait for the cascade to appear
    const selects = page.locator('.MuiSelect-root');
    await selects.first().waitFor({ timeout: 10000 });

    // Select education system
    await selects.nth(0).click();
    await page.getByRole('option', { name: 'Россия' }).click();

    // Select program
    await selects.nth(1).click();
    await page.getByRole('option', { name: 'Основная образовательная программа' }).click();

    // Select grade
    await selects.nth(2).click();
    await page.getByRole('option', { name: '1' }).click();

    // Select subject
    await selects.nth(3).click();
    await page.getByRole('option', { name: 'математика' }).click();

    // Click Apply and wait for the PUT request
    await page.getByRole('button', { name: 'Применить' }).click();
    await page.waitForResponse(
      (resp) => resp.url().includes('/api/v1/profile/preferences') && resp.request().method() === 'PUT' && resp.status() === 200,
      { timeout: 5000 },
    );

    // Assertions
    expect(putRequests.length).toBe(1);

    const payload = putRequests[0].payload as Record<string, unknown>;
    expect(payload.selectedEducationSystemId).toBe(1);
    expect(payload.selectedEducationSystemName).toBe('Россия');
    expect(payload.selectedProgramId).toBe(1);
    expect(payload.selectedProgramName).toBe('Основная образовательная программа');
    expect(payload.selectedGradeId).toBe(1);
    expect(payload.selectedGradeName).toBe('1');
    expect(payload.selectedSubjectId).toBe(1);
    expect(payload.selectedSubjectName).toBe('математика');

    // Reload and verify restoration
    await page.reload();
    await page.waitForURL(`${BASE_URL}/content`, { timeout: 15000 });
    await page.waitForResponse(
      (resp) => resp.url().includes('/api/v1/profile/preferences') && resp.status() === 200,
      { timeout: 15000 },
    );

    // After reload, breadcrumbs or cascade should show the saved context
    await expect(page.getByText('Основная образовательная программа')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('математика')).toBeVisible({ timeout: 10000 });
  });

  test('second Apply without changes does not send additional PUT', async ({ page }) => {
    putRequests = [];
    trackPutRequests(page);

    await loginViaApi(page);
    await page.goto(`${BASE_URL}/content`);

    // Context is already persisted, so breadcrumbs are shown. Open edit popover.
    await page.getByRole('button', { name: 'Изменить' }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Изменить' }).click();

    // Apply without making changes
    await page.getByRole('button', { name: 'Применить' }).click();
    await page.waitForTimeout(500);

    // No new PUT because values match the already persisted context
    expect(putRequests.length).toBe(0);
  });
});

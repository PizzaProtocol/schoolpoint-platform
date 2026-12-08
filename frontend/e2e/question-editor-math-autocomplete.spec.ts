import { expect, test } from '@playwright/test';

/**
 * Real-browser regression for the MATH autocomplete inside the Question
 * Editor's own `BlockEditor`.
 *
 * This deliberately uses the production exercise-edit route and a real
 * `QuestionComposer` dialog. The Lesson Editor harness is covered by
 * `math-autocomplete.spec.ts` and must not be treated as proof for this
 * separate editor.
 */

const BASE = 'http://localhost:3002';
const API = 'http://localhost:8080/api/v1';
const CREDENTIALS = { identifier: 'admin', password: 'Qwerty123123!' };

let accessToken = '';
let exerciseId = '';

test.describe.serial('Question editor — MATH inline autocomplete', () => {
  const consoleErrors: string[] = [];

  test.beforeAll(async () => {
    const login = await fetch(`${API}/identity/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(CREDENTIALS),
    });
    if (!login.ok) {
      throw new Error(`Login failed: ${login.status} ${await login.text()}`);
    }
    const loginBody = await login.json() as { accessToken: string };
    accessToken = loginBody.accessToken;

    const create = await fetch(`${API}/exercises`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        title: `E2E Question Editor math autocomplete ${Date.now()}`,
        description: 'Temporary fixture for the Question Editor autocomplete scenario',
        exerciseType: 'QUIZ',
      }),
    });
    if (!create.ok) {
      throw new Error(`Exercise fixture creation failed: ${create.status} ${await create.text()}`);
    }
    const exercise = await create.json() as { id: number };
    exerciseId = String(exercise.id);
  });

  test.afterAll(async () => {
    if (accessToken === '' || exerciseId === '') return;
    await fetch(`${API}/exercises/${exerciseId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  });

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));

    await page.addInitScript(({ token }) => {
      localStorage.setItem('sp.auth.access-token.v1', token);
    }, { token: accessToken });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  test('mouse and Enter choose sqrt without losing Question Editor input focus', async ({ page }) => {
    test.setTimeout(45_000);

    await page.goto(`${BASE}/content/exercises/${exerciseId}/edit?question=new`);
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 20_000 });

    // Create the MATH block through the real Question Composer toolbar.
    await page.getByRole('button', { name: 'Пример', exact: true }).click();
    const input = page.getByLabel('Математическое выражение (LaTeX)');
    await expect(input).toBeVisible();
    await input.click();

    // Mouse selection: \sq → \sqrt{} and the caret must stay inside braces.
    await input.pressSequentially('\\sq');
    await expect(input).toHaveValue('\\sq');
    const listbox = page.getByRole('listbox', { name: 'Команды формул' });
    await expect(listbox).toBeVisible();
    const sqrtOption = page.getByRole('option', { name: '\\sqrt{x} Квадратный корень' });
    await expect(sqrtOption).toBeVisible();

    await sqrtOption.click();
    await expect(input).toHaveValue('\\sqrt{}');
    await expect(input).toBeFocused();
    await expect(listbox).toHaveCount(0);

    // The restored caret is between the braces, so input extends the radicand.
    await input.pressSequentially('x+1');
    await expect(input).toHaveValue('\\sqrt{x+1}');
    await expect(input).toBeFocused();

    // Keyboard selection: clear, retype \sq, then commit the same option with Enter.
    await input.fill('');
    await input.pressSequentially('\\sq');
    await expect(input).toHaveValue('\\sq');
    await expect(listbox).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('\\sqrt{}');
    await expect(input).toBeFocused();
    await expect(listbox).toHaveCount(0);

    await input.pressSequentially('x+1');
    await expect(input).toHaveValue('\\sqrt{x+1}');
    await expect(input).toBeFocused();
  });
});

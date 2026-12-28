import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import { installAuthorMockRoutes } from './e6-helpers';

const FIXTURE_PATH = path.resolve(process.cwd(), 'e2e/fixtures/e6-informal-cyrillic.pdf');

async function openAuthorWithFlatPdf(page: Page): Promise<void> {
  await page.goto('/e2e/e6-pdf-author.html');
  await page.getByTestId('e6-file-input').setInputFiles(FIXTURE_PATH);
  await expect(page.getByTestId('pdf-toolbar')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('canvas.react-pdf__Page__canvas').first()).toBeVisible({ timeout: 30000 });
}

async function createManualFieldByDrag(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Дизайн' }).click();
  const canvas = page.locator('canvas.react-pdf__Page__canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const startX = box!.x + box!.width * 0.84;
  const startY = box!.y + box!.height * 0.30;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 60, startY + 24, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('[data-field-id]')).toHaveCount(1, { timeout: 10000 });
}

test.describe('E6.3 — degradation: detector outage & 409 conflict', () => {
  test.use({ viewport: { width: 1440, height: 1000 } });

  test('503 detector unavailable → clear message, manual field create/edit/fill continues', async ({ page }) => {
    test.setTimeout(60_000);
    const state = await installAuthorMockRoutes(page);
    state.detectMode = '503';
    await openAuthorWithFlatPdf(page);

    await page.getByRole('button', { name: 'Найти поля' }).click();
    await expect.poll(() => state.detectCalls.length, { timeout: 10000 }).toBe(1);
    await expect(page.getByText(/Сервис распознавания временно недоступен\. Поля можно создать вручную\./)).toBeVisible({
      timeout: 10000,
    });

    await createManualFieldByDrag(page);
    await page.getByRole('button', { name: 'Заполнить' }).click();
    const hit = page.locator('[data-fill-hit-area]').first();
    await expect(hit).toBeVisible({ timeout: 10000 });
    const fieldId = await hit.getAttribute('data-field-id');
    await hit.click({ force: true });
    const input = page.locator(`input[data-fill-visual][data-field-id="${fieldId}"]`);
    await input.fill('Ручное поле');
    await expect(input).toHaveValue('Ручное поле');
  });

  test('504 detector timeout → clear message, manual flow continues', async ({ page }) => {
    test.setTimeout(60_000);
    const state = await installAuthorMockRoutes(page);
    state.detectMode = '504';
    await openAuthorWithFlatPdf(page);

    await page.getByRole('button', { name: 'Найти поля' }).click();
    await expect(page.getByText(/Сервис распознавания не ответил вовремя\. Поля можно создать вручную\./)).toBeVisible({
      timeout: 10000,
    });
    await createManualFieldByDrag(page);
  });

  test('409 conflict on field save keeps local edits and shows actionable conflict error', async ({ page }) => {
    test.setTimeout(60_000);
    const state = await installAuthorMockRoutes(page);
    state.conflictOnNextFieldSave = true;
    await openAuthorWithFlatPdf(page);

    await createManualFieldByDrag(page);
    await expect.poll(() => state.conflictOnNextFieldSave, { timeout: 10000 }).toBe(false);
    await expect(
      page.getByText(/Документ был изменён в другой сессии\. Ваши правки сохранены локально/).first(),
    ).toBeVisible({ timeout: 10000 });
    // Local field is not lost on conflict.
    await expect(page.locator('[data-field-id]')).toHaveCount(1);
    // Editing still works locally after the failed save.
    await page.locator('[data-field-id]').first().click({ force: true });
    await expect(page.getByText('Свойства поля')).toBeVisible();
  });
});

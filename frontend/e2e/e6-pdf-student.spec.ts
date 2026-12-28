import { test, expect } from '@playwright/test';
import { installStudentMockRoutes } from './e6-helpers';

const STUDENT_ANSWERS: Record<string, string> = {
  'aaaaaaaa-aaaa-4aaa-8aaa-000000000001': 'Привет, мир',
  'aaaaaaaa-aaaa-4aaa-8aaa-000000000002': 'Столица',
  'aaaaaaaa-aaaa-4aaa-8aaa-000000000003': 'Париж',
};

test.describe('E6.2 — student E2E: safe DTO → Cyrillic fill → submit', () => {
  test.use({ viewport: { width: 1440, height: 1000 } });

  test('published exercise with accepted informal fields: no answer/annotation leak, submit maps server ids', async ({ page }) => {
    test.setTimeout(90_000);
    const state = await installStudentMockRoutes(page);
    await page.goto('/e2e/e6-pdf-student.html');

    // Student-safe DTO contract: no author reference answers/annotations/value.
    await expect.poll(() => state.submitCalls >= 0 && state.studentDocResponseKeys != null).toBe(true);
    expect(state.studentDocResponseKeys).not.toContain('annotations');
    expect(state.studentFieldResponseKeys).not.toContain('correctAnswers');
    expect(state.studentFieldResponseKeys).not.toContain('annotations');
    expect(state.studentFieldResponseKeys).not.toContain('value');
    expect(JSON.stringify(state.studentDocs)).not.toContain('correctAnswers');
    expect(JSON.stringify(state.studentDocs)).not.toContain('annotations');
    expect(JSON.stringify(state.studentDocs)).not.toContain('Секретная пометка автора');

    // PDF renders and fields are fillable.
    await expect(page.locator('canvas.react-pdf__Page__canvas').first()).toBeVisible({ timeout: 30000 });
    const hitAreas = page.locator('[data-fill-hit-area]');
    await expect(hitAreas).toHaveCount(3, { timeout: 20000 });
    await expect(page.getByText('Секретная пометка автора')).toHaveCount(0);

    for (let i = 0; i < 3; i += 1) {
      const hit = hitAreas.nth(i);
      const fieldId = await hit.getAttribute('data-field-id');
      expect(fieldId).toBeTruthy();
      await hit.click({ force: true });
      const input = page.locator(`input[data-fill-visual][data-field-id="${fieldId}"]`);
      await expect(input).toBeVisible({ timeout: 5000 });
      await input.fill(STUDENT_ANSWERS[fieldId!]);
      await expect(input).toHaveValue(STUDENT_ANSWERS[fieldId!]);
    }

    await page.getByRole('button', { name: 'Отправить ответы' }).click();
    await expect.poll(() => state.submitCalls, { timeout: 10000 }).toBe(1);
    await expect(page.getByText(/Проверено: 3 из 3 баллов/)).toBeVisible({ timeout: 10000 });

    // answer_json keys are server field UUIDs; snapshot_json carries references.
    expect(state.submittedAnswers).toEqual(STUDENT_ANSWERS);
    expect(state.storedAnswerJson).toEqual(STUDENT_ANSWERS);
    expect(Object.keys(state.storedAnswerJson ?? {}).sort()).toEqual(
      Object.keys(STUDENT_ANSWERS).sort(),
    );
    expect(state.storedSnapshotJson).toEqual([
      { fieldId: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', correctAnswers: ['Привет, мир'] },
      { fieldId: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002', correctAnswers: ['Столица'] },
      { fieldId: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003', correctAnswers: ['Париж'] },
    ]);
  });
});

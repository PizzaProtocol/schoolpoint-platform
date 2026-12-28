import { test, expect, type Download, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { installAuthorMockRoutes, type E6AuthorMockState } from './e6-helpers';

const FIXTURE_PATH = path.resolve(process.cwd(), 'e2e/fixtures/e6-informal-cyrillic.pdf');
const DETECT_RESPONSE_PATH = path.resolve(
  process.cwd(),
  'e2e/fixtures/e6-informal-cyrillic.detect.json',
);
const detectFixture = JSON.parse(readFileSync(DETECT_RESPONSE_PATH, 'utf-8')) as {
  fields: Array<{ rect: { x: number; y: number; width: number; height: number }; candidateType?: string }>;
};

async function extractTextFromPdf(bytes: Uint8Array): Promise<string> {
  // pdfjs-dist legacy build works in Node without a DOM/worker.
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as {
    getDocument: (src: { data: Uint8Array; useWorkerFetch?: boolean; isEvalSupported?: boolean }) => {
      promise: Promise<{
        numPages: number;
        getPage: (n: number) => Promise<{
          getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
        }>;
        destroy?: () => Promise<void>;
      }>;
    };
  };
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  try {
    const parts: string[] = [];
    for (let pageNo = 1; pageNo <= doc.numPages; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if (typeof item.str === 'string') parts.push(item.str);
      }
    }
    return parts.join(' ');
  } finally {
    if (typeof doc.destroy === 'function') await doc.destroy();
  }
}

async function downloadViaMenu(page: Page, itemName: string): Promise<Download> {
  await page.getByLabel('Дополнительные действия').click();
  const item = page.getByRole('menuitem', { name: itemName });
  await expect(item).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    item.click(),
  ]);
  return download;
}

async function readDownload(download: Download): Promise<Uint8Array> {
  const filePath = await download.path();
  expect(filePath, 'download path').toBeTruthy();
  return new Uint8Array(readFileSync(filePath!));
}

async function setColorInput(page: Page, color: string): Promise<void> {
  const input = page.locator('input[type="color"]').first();
  await expect(input).toBeVisible();
  await input.evaluate((el, value) => {
    const inputEl = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(inputEl, value);
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    inputEl.dispatchEvent(new Event('change', { bubbles: true }));
  }, color);
}

test.describe('E6.1 — author E2E: flat PDF → detect → merge → fill/annotate → save/reload → export', () => {
  test.use({ viewport: { width: 1440, height: 1000 } });

  test('full author scenario with Cyrillic, color, reference answers and annotations', async ({ page }) => {
    test.setTimeout(120_000);
    const consoleErrors: string[] = [];
    const requestUrls: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));
    page.on('request', (req) => requestUrls.push(req.url()));

    const state: E6AuthorMockState = await installAuthorMockRoutes(page);
    await page.goto('/e2e/e6-pdf-author.html');

    // 1. Upload flat PDF (0 AcroForm fields) → CTA visible.
    const fileInput = page.getByTestId('e6-file-input');
    await expect(fileInput).toBeVisible({ timeout: 15000 });
    await fileInput.setInputFiles(FIXTURE_PATH);
    await expect(page.getByTestId('pdf-toolbar')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('pdf-detect-cta')).toContainText('В документе нет готовых полей');
    await expect(page.locator('canvas.react-pdf__Page__canvas').first()).toBeVisible({ timeout: 30000 });

    // 2. Detect from VIEW (flat document) via same-origin /api/detect-fields.
    await page.getByRole('button', { name: 'Найти поля' }).click();
    await expect(page.getByTestId('pdf-suggestion-actions')).toBeVisible({ timeout: 30000 });
    expect(state.detectCalls.length).toBeGreaterThanOrEqual(1);
    for (const call of state.detectCalls) {
      const url = new URL(call.url);
      expect(url.pathname).toBe('/api/detect-fields');
      expect(url.origin).toBe(new URL(page.url()).origin);
    }
    expect(requestUrls.some((u) => u.includes(':8000'))).toBe(false);

    // Ghost layer candidateType badges.
    const overlay = page.getByTestId('pdf-suggestion-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText('Ячейка таблицы').first()).toBeVisible();
    await expect(overlay.getByText('Скобки').first()).toBeVisible();
    await expect(overlay.getByText('Точка вставки').first()).toBeVisible();
    await expect(overlay.getByText('Линия').first()).toBeVisible();
    await expect(
      page.locator('[data-testid^="pdf-suggestion-actions-"] button', { hasText: 'Принять' }).first(),
    ).toBeVisible();

    // 3. Add one manual field, then «Добавить все новые», verify preservation & Undo/Redo.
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

    await page.getByTestId('pdf-suggestion-add-all').click();
    const expectedAfterMerge = detectFixture.fields.length + 1;
    await expect(page.locator('[data-field-id]')).toHaveCount(expectedAfterMerge, { timeout: 10000 });

    // Undo removes accepted batch but keeps manual field; Redo reapplies one step.
    await page.getByRole('button', { name: 'Отменить' }).click();
    await expect(page.locator('[data-field-id]')).toHaveCount(1, { timeout: 5000 });
    await page.getByRole('button', { name: 'Повторить' }).click();
    await expect(page.locator('[data-field-id]')).toHaveCount(expectedAfterMerge, { timeout: 5000 });

    // Optional: 1-click TEXT field from a missed raw line.
    const lineCreateButtons = page.getByRole('button', { name: 'Создать поле на линии' });
    if (await lineCreateButtons.count()) {
      await lineCreateButtons.first().click();
      await expect(page.locator('[data-field-id]')).toHaveCount(expectedAfterMerge + 1, { timeout: 5000 });
    }

    // 4. Fill Cyrillic value, color, annotation (TEXT_BOX with Cyrillic).
    await page.getByRole('button', { name: 'Заполнить' }).click();
    const hitAreas = page.locator('[data-fill-hit-area]');
    await expect(hitAreas.first()).toBeVisible({ timeout: 10000 });
    const firstHit = hitAreas.first();
    const filledFieldId = await firstHit.getAttribute('data-field-id');
    expect(filledFieldId).toBeTruthy();
    await firstHit.click({ force: true });
    const fillInput = page.locator(`input[data-fill-visual][data-field-id="${filledFieldId}"]`);
    await expect(fillInput).toBeVisible({ timeout: 5000 });
    await fillInput.fill('Привет, мир');
    await expect(fillInput).toHaveValue('Привет, мир');

    await page.getByRole('button', { name: 'Дизайн' }).click();
    const fieldWidget = page.locator(`[data-field-id="${filledFieldId}"]`).first();
    await fieldWidget.click({ force: true });
    await expect(page.getByText('Свойства поля')).toBeVisible();
    await setColorInput(page, '#c00000');
    await expect(page.getByText('#c00000')).toBeVisible();

    // Annotation TEXT_BOX with Cyrillic text.
    const annotationTools = page.getByTestId('pdf-annotation-tools');
    await annotationTools.getByRole('button', { name: 'Текст' }).click();
    const textBox = page.locator('[data-text-box-id]').first();
    await expect(textBox).toBeVisible({ timeout: 5000 });
    await textBox.dispatchEvent('dblclick');
    const editInput = page.getByLabel('Редактирование текста');
    await expect(editInput).toBeVisible();
    await editInput.fill('Пояснение автора');
    await editInput.press('Enter');
    await expect(page.locator('[data-text-box-id]').first()).toContainText('Пояснение автора');

    // Wait for debounced autosaves (fields + annotations).
    await expect.poll(() => state.fieldSaves.length, { timeout: 10000 }).toBeGreaterThan(0);
    await expect.poll(
      () => state.fieldSaves.at(-1)?.body.some((f) => f.value === 'Привет, мир'),
      { timeout: 10000 },
    ).toBe(true);
    await expect.poll(() => state.annotationSaves.length, { timeout: 10000 }).toBeGreaterThan(0);
    await expect.poll(
      () => state.annotationSaves.at(-1)?.body.some((a) => a.textContent === 'Пояснение автора'),
      { timeout: 10000 },
    ).toBe(true);

    // E1.1 save contract: new fields/annotations use id:null + clientKey.
    expect(state.newFieldPayloads.length).toBeGreaterThan(0);
    for (const dto of state.newFieldPayloads) {
      expect(dto.id).toBeNull();
      expect(typeof dto.clientKey).toBe('string');
      expect((dto.clientKey as string).length).toBeGreaterThan(0);
    }
    expect(state.newAnnotationPayloads.length).toBeGreaterThan(0);
    for (const dto of state.newAnnotationPayloads) {
      expect(dto.id).toBeNull();
      expect(typeof dto.clientKey).toBe('string');
      expect((dto.clientKey as string).length).toBeGreaterThan(0);
    }

    // Server UUID reconciliation + incremented ETag on annotation replace.
    const latestFieldSave = state.fieldSaves.at(-1)!;
    expect(latestFieldSave.saved.every((f) => typeof f.id === 'string' && f.id.length > 0)).toBe(true);
    const latestAnnotationSave = state.annotationSaves.at(-1)!;
    expect(latestAnnotationSave.expectedVersion).toBe(latestAnnotationSave.version - 1);
    expect(latestAnnotationSave.expectedVersion).toBeGreaterThanOrEqual(1);
    expect(state.fieldSaves[0].expectedVersion).toBe(1);

    // Authoring reference answers (correctAnswers) follow the same bulk-PUT path.
    const targetField = (state.doc.fields as Array<Record<string, unknown>>).find(
      (f) => f.value === 'Привет, мир',
    );
    expect(targetField, 'filled field persisted').toBeTruthy();
    const fieldsWithAnswers = (state.doc.fields as Array<Record<string, unknown>>).map((f) =>
      f.id === targetField!.id
        ? { ...f, correctAnswers: JSON.stringify(['Привет, мир']) }
        : f,
    );
    const versionBeforeAnswer = Number(state.doc.version);
    const answerPut = await page.evaluate(
      async ({ url, payload }) => {
        const resp = await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer e2e-token' },
          body: JSON.stringify(payload),
        });
        return { status: resp.status, etag: resp.headers.get('etag') };
      },
      {
        url: `/api/v1/exercises/1/pdf-documents/doc-e6/fields?expectedVersion=${String(versionBeforeAnswer)}`,
        payload: fieldsWithAnswers,
      },
    );
    expect(answerPut.status).toBe(200);
    expect(answerPut.etag).toBe(`"${String(versionBeforeAnswer + 1)}"`);

    // 5. Reload → fields, server IDs, reference answers, color and annotations restored.
    await page.reload();
    await expect(page.getByTestId('pdf-toolbar')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('canvas.react-pdf__Page__canvas').first()).toBeVisible({ timeout: 30000 });
    const reloadedDoc = await page.evaluate(() => window.__e6AuthorDoc ?? null);
    expect(reloadedDoc).toBeTruthy();
    const reloadedView = reloadedDoc as unknown as {
      fields: Array<Record<string, unknown>>;
      annotations?: Array<Record<string, unknown>>;
    };
    const reloadedFields = reloadedView.fields;
    const reloadedAnnotations = reloadedView.annotations ?? [];
    expect(reloadedFields.length).toBeGreaterThanOrEqual(expectedAfterMerge);
    expect(reloadedFields.every((f) => typeof f.id === 'string' && f.id.length > 0)).toBe(true);
    const reloadedFilled = reloadedFields.find((f) => f.value === 'Привет, мир');
    expect(reloadedFilled, 'reloaded field value').toBeTruthy();
    expect(reloadedFilled?.textColor).toBe('#c00000');
    expect(reloadedFilled?.correctAnswers).toBe(JSON.stringify(['Привет, мир']));
    expect(reloadedFields.some((f) => f.correctAnswers != null)).toBe(true);
    expect(reloadedAnnotations.some((a) => a.textContent === 'Пояснение автора')).toBe(true);

    await page.getByRole('button', { name: 'Заполнить' }).click();
    await expect(page.locator('[data-fill-preview]', { hasText: 'Привет, мир' }).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator('[data-text-box-id]', { hasText: 'Пояснение автора' }).first()).toBeVisible();

    // 6. Export FILLABLE and FLATTEN; check Cyrillic, color and annotations.
    const fillableDownload = await downloadViaMenu(page, 'Сохранить заполняемый');
    const fillableBytes = await readDownload(fillableDownload);
    const fillableDoc = await PDFDocument.load(fillableBytes);
    const fillableForm = fillableDoc.getForm();
    const formValues = fillableForm.getFields().map((field) => {
      try {
        return formFieldsText(field);
      } catch {
        return '';
      }
    });
    expect(formValues.join(' | ')).toContain('Привет, мир');
    const fillableText = await extractTextFromPdf(fillableBytes);
    expect(fillableText).toContain('Пояснение автора');
    // Color: inspect form field default appearance / appearance streams for red.
    const appearanceText = fillableForm.getFields()
      .map((field) => String((field.acroField as unknown as { getDefaultAppearance?: () => string }).getDefaultAppearance?.() ?? ''))
      .join(' ');
    expect(appearanceText).toMatch(/0\.75\d*\s+0\s+0\s+rg|0\.75\d*\s+0\s+0\s+RG/);

    const flattenDownload = await downloadViaMenu(page, 'Отправить (сгладить)');
    const flattenBytes = await readDownload(flattenDownload);
    const flattenText = await extractTextFromPdf(flattenBytes);
    expect(flattenText).toContain('Привет, мир');
    expect(flattenText).toContain('Пояснение автора');
    expect((await PDFDocument.load(flattenBytes)).getForm().getFields()).toHaveLength(0);

    // No uncaught browser console/page errors from the flow.
    expect(consoleErrors.filter((e) => !e.includes('React does not recognize'))).toEqual([]);
  });
});

function formFieldsText(field: unknown): string {
  const maybe = field as { getText?: () => string | undefined; getName?: () => string };
  if (typeof maybe.getText === 'function') {
    return maybe.getText() ?? '';
  }
  return '';
}

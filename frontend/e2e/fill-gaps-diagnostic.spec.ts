import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3000';

test.describe('FILL_GAPS inline editor diagnostic', () => {
  test('create exercise, open FILL_GAPS, type text, make gap, inspect DOM', async ({ page }) => {
    // 1. Login
    await page.goto(`${BASE}/login`);
    await page.waitForLoadState('networkidle');
    await page.locator('input').first().fill('admin@schoolpoint.local');
    await page.locator('input[type="password"]').first().fill('Qwerty123123!');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle');

    // 2. Create exercise via UI
    await page.goto(`${BASE}/content/exercises/new`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    // Fill title using first visible text input on the page (outside sidebar)
    const titleInput = page.locator('.MuiCard-root input[type="text"], .MuiCard-root input:not([type])').first();
    await titleInput.waitFor({ state: 'visible', timeout: 5000 });
    await titleInput.click();
    await titleInput.fill('E2E Fill-Gaps Test');
    await page.waitForTimeout(300);

    // Click "Создать и добавить вопросы"
    await page.getByText('Создать и добавить вопросы').click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // 3. Now on edit page — click "Добавить вопрос"
    await page.getByText('Добавить вопрос').click();
    await page.waitForTimeout(1000);

    // 4. Wait for QuestionComposer dialog (title "Новый вопрос")
    const dialogTitle = page.getByText('Новый вопрос').first();
    await expect(dialogTitle).toBeVisible({ timeout: 10000 });
    console.log('[DIAG] QuestionComposer dialog is open');

    await page.screenshot({ path: 'e2e/fill-gaps-01-dialog-open.png' });

    // 5. Select FILL_GAPS type from the dropdown
    // The question type selector is a MUI Select with the label showing current type
    // Find the select by looking for the one that shows question types
    const typeSelect = page.locator('.MuiDialog-root .MuiSelect-select').last();
    const isTypeSelectVisible = await typeSelect.isVisible({ timeout: 3000 }).catch(() => false);
    console.log('[DIAG] Type select visible:', isTypeSelectVisible);

    if (isTypeSelectVisible) {
      await typeSelect.click();
      await page.waitForTimeout(300);
      // Look for "Пропуски в тексте" option
      const fillGapsOption = page.getByRole('option', { name: /Пропуски/i });
      if (await fillGapsOption.isVisible({ timeout: 2000 }).catch(() => false)) {
        await fillGapsOption.click();
        await page.waitForTimeout(1000);
        console.log('[DIAG] FILL_GAPS type selected');
        // Dismiss dropdown if still open by clicking the editor area header
        const header = page.getByText('УСЛОВИЕ ЗАДАНИЯ');
        if (await header.isVisible({ timeout: 1000 }).catch(() => false)) {
          await header.click();
          await page.waitForTimeout(300);
        }
      } else {
        console.log('[DIAG] FILL_GAPS option not found in dropdown');
        await page.screenshot({ path: 'e2e/fill-gaps-02-no-option.png', fullPage: true });
      }
    }

    await page.screenshot({ path: 'e2e/fill-gaps-02-type-selected.png' });

    // 6. Find the contentEditable editor inside the dialog
    const editor = page.locator('.MuiDialog-root [data-composer-root][contenteditable="true"]');
    const editorVisible = await editor.isVisible({ timeout: 5000 }).catch(() => false);
    console.log('[DIAG] FillGapsInlineEditor visible:', editorVisible);

    if (!editorVisible) {
      // Fallback: any contentEditable inside dialog
      const anyEditable = page.locator('.MuiDialog-root [contenteditable="true"]');
      const count = await anyEditable.count();
      console.log('[DIAG] Fallback contentEditable count:', count);
      if (count > 0) {
        console.log('[DIAG] Using first fallback editor');
      } else {
        await page.screenshot({ path: 'e2e/fill-gaps-03-no-editor.png', fullPage: true });
        console.log('[DIAG] No contentEditable found — aborting');
        return;
      }
    }

    const activeEditor = editorVisible ? editor : page.locator('.MuiDialog-root [contenteditable="true"]').first();

    // 7. Click editor — try normal click, fallback to force click
    const editorBox = await activeEditor.boundingBox({ timeout: 5000 }).catch(() => null);
    if (editorBox) {
      await activeEditor.click({ position: { x: Math.min(50, editorBox.width / 2), y: Math.min(10, editorBox.height / 2) } });
    } else {
      await activeEditor.click({ force: true });
    }
    await page.waitForTimeout(200);
    await page.keyboard.type('Every morning, Tom gets up at seven o\'clock and opens the window.', { delay: 10 });
    await page.waitForTimeout(500);

    const textAfterType = await activeEditor.textContent();
    console.log('[DIAG] Text after typing:', textAfterType);
    await page.screenshot({ path: 'e2e/fill-gaps-03-text-typed.png' });

    // 8. Select "gets" via Selection API
    await activeEditor.evaluate((el) => {
      // Find first text node inside the editor
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const textNode = walker.nextNode();
      if (!textNode) return;
      const text = textNode.textContent || '';
      const idx = text.indexOf('gets');
      if (idx === -1) return;

      const range = document.createRange();
      range.setStart(textNode, idx);
      range.setEnd(textNode, idx + 'gets'.length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await page.waitForTimeout(300);

    const sel = await page.evaluate(() => {
      const s = window.getSelection();
      return s && !s.isCollapsed ? s.toString() : null;
    });
    console.log('[DIAG] Selection:', sel);
    await page.screenshot({ path: 'e2e/fill-gaps-04-selected.png' });

    // 9. Click "Сделать пропуск"
    const gapBtn = page.getByText('Сделать пропуск');
    const gapBtnVisible = await gapBtn.isVisible({ timeout: 3000 }).catch(() => false);
    console.log('[DIAG] "Сделать пропуск" visible:', gapBtnVisible);

    if (gapBtnVisible) {
      await gapBtn.click();
      await page.waitForTimeout(1000);
      console.log('[DIAG] Gap created');
    } else {
      console.log('[DIAG] "Сделать пропуск" not found');
      await page.screenshot({ path: 'e2e/fill-gaps-04b-no-button.png', fullPage: true });
      return;
    }

    await page.screenshot({ path: 'e2e/fill-gaps-05-after-gap.png', fullPage: true });

    // 10. Inspect DOM
    const gapCount = await activeEditor.locator('[data-gap-id]').count();
    const textBlockCount = await activeEditor.locator('[data-block-id]').count();
    const fullText = await activeEditor.textContent();
    console.log('[DIAG] Gap widgets:', gapCount, '| Text blocks:', textBlockCount);
    console.log('[DIAG] Full text:', fullText);
    console.log('[DIAG] "gets" present:', fullText?.includes('gets'));
    console.log('[DIAG] "morning" present:', fullText?.includes('morning'));

    if (gapCount > 0) {
      const gapDetails = await activeEditor.locator('[data-gap-id]').first().evaluate((el) => ({
        gapId: el.dataset.gapId,
        display: window.getComputedStyle(el).display,
        childDisplay: el.firstElementChild ? window.getComputedStyle(el.firstElementChild as HTMLElement).display : null,
        text: el.textContent,
        rect: el.getBoundingClientRect(),
      }));
      console.log('[DIAG] First gap:', JSON.stringify(gapDetails, null, 2));
    }

    // Full DOM structure
    const dom = await activeEditor.evaluate((el) => {
      const children: Array<Record<string, string | number | null>> = [];
      for (const child of Array.from(el.childNodes)) {
        if (child instanceof HTMLElement) {
          const r = child.getBoundingClientRect();
          children.push({
            type: child.dataset.gapId ? 'GAP' : child.dataset.blockId ? 'TEXT' : 'OTHER',
            tag: child.tagName,
            text: (child.textContent || '').substring(0, 60),
            display: window.getComputedStyle(child).display,
            x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          });
        } else if (child.nodeType === Node.TEXT_NODE && child.textContent) {
          children.push({ type: 'TEXT_NODE', text: child.textContent.substring(0, 60) });
        }
      }
      return { count: el.childNodes.length, children };
    });
    console.log('[DIAG] DOM:', JSON.stringify(dom, null, 2));

    await page.screenshot({ path: 'e2e/fill-gaps-06-final.png', fullPage: true });

    // Assertions
    expect(gapCount, 'Should have ≥1 gap widget').toBeGreaterThanOrEqual(1);
    expect(fullText?.includes('morning'), '"morning" should be in text').toBe(true);
  });
});

import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3001';

test('QuestionComposer dialog layout diagnostic', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 900 });

  await page.goto(`${BASE}/login`);
  await page.waitForLoadState('networkidle');
  await page.locator('input').first().fill('admin@schoolpoint.local');
  await page.locator('input[type="password"]').first().fill('Qwerty123123!');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => {});
  await page.waitForLoadState('networkidle');

  // Go to exercise edit page
  await page.goto(`${BASE}/content/exercises/18/edit`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);

  // Try to open QuestionComposer - click "Добавить вопрос" or edit existing
  const addBtn = page.getByText('Добавить вопрос');
  const editBtn = page.locator('button:has-text("Редактировать"), a:has-text("Редактировать")').first();

  if (await addBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await addBtn.click();
    await page.waitForTimeout(1500);
  } else if (await editBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await editBtn.click();
    await page.waitForTimeout(1500);
  }

  // Wait for dialog
  const dialog = page.locator('.MuiDialog-root');
  const dialogVisible = await dialog.isVisible({ timeout: 5000 }).catch(() => false);
  console.log('[DLG] Dialog visible:', dialogVisible);

  if (!dialogVisible) {
    console.log('[DLG] No dialog found, taking screenshot of current state');
    await page.screenshot({ path: 'e2e/dialog-no-dialog.png', fullPage: true });
    return;
  }

  await page.screenshot({ path: 'e2e/dialog-open.png', fullPage: true });

  // 1. Viewport
  const vw = await page.evaluate(() => window.innerWidth);
  console.log('[DLG] Viewport width:', vw);

  // 2. Dialog paper
  const paperInfo = await page.evaluate(() => {
    const paper = document.querySelector('.MuiDialog-root .MuiDialog-paper');
    if (!paper) return null;
    const rect = paper.getBoundingClientRect();
    const cs = window.getComputedStyle(paper);
    return {
      rectLeft: Math.round(rect.left),
      rectRight: Math.round(rect.right),
      rectWidth: Math.round(rect.width),
      rectHeight: Math.round(rect.height),
      clientWidth: paper.clientWidth,
      scrollWidth: paper.scrollWidth,
      computedWidth: cs.width,
      computedMinWidth: cs.minWidth,
      computedMaxWidth: cs.maxWidth,
      computedDisplay: cs.display,
      computedOverflow: cs.overflow,
      computedOverflowX: cs.overflowX,
      computedBoxSizing: cs.boxSizing,
    };
  });
  console.log('[DLG] Dialog paper:', JSON.stringify(paperInfo, null, 2));

  // 3. DialogContent (the flex container with two columns)
  const contentInfo = await page.evaluate(() => {
    const content = document.querySelector('.MuiDialog-root .MuiDialogContent-root');
    if (!content) return null;
    const rect = content.getBoundingClientRect();
    const cs = window.getComputedStyle(content);
    return {
      rectLeft: Math.round(rect.left),
      rectRight: Math.round(rect.right),
      rectWidth: Math.round(rect.width),
      clientWidth: content.clientWidth,
      scrollWidth: content.scrollWidth,
      computedWidth: cs.width,
      computedDisplay: cs.display,
      computedFlex: cs.flex,
      computedOverflow: cs.overflow,
      computedOverflowX: cs.overflowX,
      computedBoxSizing: cs.boxSizing,
    };
  });
  console.log('[DLG] DialogContent:', JSON.stringify(contentInfo, null, 2));

  // 4. Left and right columns
  const columns = await page.evaluate(() => {
    const content = document.querySelector('.MuiDialog-root .MuiDialogContent-root');
    if (!content) return [];
    const children = Array.from(content.children);
    return children.map((child) => {
      if (child instanceof HTMLElement) {
        const rect = child.getBoundingClientRect();
        const cs = window.getComputedStyle(child);
        return {
          tag: child.tagName,
          cls: (child.className || '').toString().substring(0, 60),
          rectLeft: Math.round(rect.left),
          rectRight: Math.round(rect.right),
          rectWidth: Math.round(rect.width),
          clientWidth: child.clientWidth,
          scrollWidth: child.scrollWidth,
          computedWidth: cs.width,
          computedMinWidth: cs.minWidth,
          computedMaxWidth: cs.maxWidth,
          computedFlex: cs.flex,
          computedFlexBasis: cs.flexBasis,
          computedFlexShrink: cs.flexShrink,
          computedDisplay: cs.display,
          computedBoxSizing: cs.boxSizing,
          computedOverflow: cs.overflow,
        };
      }
      return null;
    }).filter(Boolean);
  });
  console.log('[DLG] Columns:', JSON.stringify(columns, null, 2));

  // 5. Find any element exceeding viewport
  const exceeding = await page.evaluate(() => {
    const vw = window.innerWidth;
    const results: Array<{tag: string; cls: string; rectRight: number; rectWidth: number; computedWidth: string; computedMinWidth: string; path: string}> = [];
    const all = document.querySelectorAll('.MuiDialog-root *');
    for (const el of all) {
      if (el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect();
        if (rect.right > vw + 1) {
          const cs = window.getComputedStyle(el);
          const pathParts: string[] = [];
          let cur: Element | null = el;
          while (cur && cur !== document.body) {
            pathParts.unshift(cur.tagName + (cur.className ? '.' + String(cur.className).split(' ')[0] : ''));
            cur = cur.parentElement;
          }
          results.push({
            tag: el.tagName,
            cls: (el.className || '').toString().substring(0, 60),
            rectRight: Math.round(rect.right),
            rectWidth: Math.round(rect.width),
            computedWidth: cs.width,
            computedMinWidth: cs.minWidth,
            path: pathParts.join(' > '),
          });
        }
      }
    }
    return results;
  });
  console.log('[DLG] Elements exceeding viewport inside dialog:', JSON.stringify(exceeding, null, 2));

  // 6. If no dialog found, check the page itself
  if (exceeding.length === 0) {
    console.log('[DLG] No elements exceed viewport inside dialog');
    // Check body
    const bodyExceeding = await page.evaluate(() => {
      const vw = window.innerWidth;
      const results: Array<{tag: string; cls: string; rectRight: number; rectWidth: number}> = [];
      for (const child of Array.from(document.body.children)) {
        if (child instanceof HTMLElement) {
          const rect = child.getBoundingClientRect();
          if (rect.right > vw + 1) {
            results.push({
              tag: child.tagName,
              cls: (child.className || '').toString().substring(0, 60),
              rectRight: Math.round(rect.right),
              rectWidth: Math.round(rect.width),
            });
          }
        }
      }
      return results;
    });
    console.log('[DLG] Body children exceeding viewport:', JSON.stringify(bodyExceeding));
  }
});

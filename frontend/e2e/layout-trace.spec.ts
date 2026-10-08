import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3001';

test('Exercise page layout trace', async ({ page }) => {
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

  // Take a screenshot of the current state
  await page.screenshot({ path: 'e2e/exercise-edit-page.png', fullPage: true });

  // 1. What's visible on the page?
  const visibleText = await page.evaluate(() => {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]'));
    return headings.map(h => h.textContent?.trim()).filter(Boolean);
  });
  console.log('[LAYOUT] Headings:', visibleText);

  // 2. Find ALL top-level layout containers
  const topLevelLayout = await page.evaluate(() => {
    const vw = window.innerWidth;
    const results: Array<{
      tag: string;
      cls: string;
      id: string;
      rectLeft: number;
      rectRight: number;
      rectWidth: number;
      clientWidth: number;
      computedDisplay: string;
      computedWidth: string;
      computedMinWidth: string;
      computedFlex: string;
      computedFlexShrink: string;
      computedBoxSizing: string;
      exceedsViewport: boolean;
    }> = [];

    // Get main content area (excluding sidebar nav)
    const mainContent = document.querySelector('main, [role="main"], .MuiContainer-root, .MuiBox-root');
    if (!mainContent) return results;

    // Traverse all children of body
    const body = document.body;
    for (const child of Array.from(body.children)) {
      if (child instanceof HTMLElement) {
        const rect = child.getBoundingClientRect();
        const cs = window.getComputedStyle(child);
        results.push({
          tag: child.tagName,
          cls: (child.className || '').toString().substring(0, 80),
          id: child.id || '',
          rectLeft: Math.round(rect.left),
          rectRight: Math.round(rect.right),
          rectWidth: Math.round(rect.width),
          clientWidth: child.clientWidth,
          computedDisplay: cs.display,
          computedWidth: cs.width,
          computedMinWidth: cs.minWidth,
          computedFlex: cs.flex,
          computedFlexShrink: cs.flexShrink,
          computedBoxSizing: cs.boxSizing,
          exceedsViewport: rect.right > vw + 1,
        });
      }
    }
    return results;
  });
  console.log('[LAYOUT] Body children:', JSON.stringify(topLevelLayout, null, 2));

  // 3. Find elements extending beyond viewport
  const overflowing = await page.evaluate(() => {
    const vw = window.innerWidth;
    const results: Array<{
      tag: string;
      cls: string;
      rectLeft: number;
      rectRight: number;
      rectWidth: number;
      clientWidth: number;
      scrollWidth: number;
      computedWidth: string;
      computedMinWidth: string;
      computedMaxWidth: string;
      computedDisplay: string;
      computedFlex: string;
      computedFlexBasis: string;
      computedFlexShrink: string;
      computedBoxSizing: string;
      computedOverflow: string;
      path: string;
    }> = [];

    const all = document.querySelectorAll('*');
    for (const el of all) {
      if (el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect();
        if (rect.right > vw + 1) {
          const cs = window.getComputedStyle(el);
          // Build a path
          const pathParts: string[] = [];
          let cur: Element | null = el;
          while (cur && cur !== document.body) {
            pathParts.unshift(cur.tagName + (cur.className ? '.' + (cur.className as string).split(' ')[0] : ''));
            cur = cur.parentElement;
          }
          results.push({
            tag: el.tagName,
            cls: (el.className || '').toString().substring(0, 80),
            rectLeft: Math.round(rect.left),
            rectRight: Math.round(rect.right),
            rectWidth: Math.round(rect.width),
            clientWidth: el.clientWidth,
            scrollWidth: el.scrollWidth,
            computedWidth: cs.width,
            computedMinWidth: cs.minWidth,
            computedMaxWidth: cs.maxWidth,
            computedDisplay: cs.display,
            computedFlex: cs.flex,
            computedFlexBasis: cs.flexBasis,
            computedFlexShrink: cs.flexShrink,
            computedBoxSizing: cs.boxSizing,
            computedOverflow: cs.overflow,
            path: pathParts.join(' > '),
          });
        }
      }
    }
    return results;
  });
  console.log('[LAYOUT] Elements exceeding viewport (rect.right > innerWidth):', JSON.stringify(overflowing, null, 2));

  // 4. Check the exercise editor content area
  const editorArea = await page.evaluate(() => {
    const vw = window.innerWidth;
    // Find all MUI Box/Grid elements that form the editor layout
    const boxes = document.querySelectorAll('.MuiBox-root');
    const results: Array<{
      cls: string;
      rectLeft: number;
      rectRight: number;
      rectWidth: number;
      clientWidth: number;
      computedWidth: string;
      computedDisplay: string;
      computedFlex: string;
      computedFlexShrink: string;
      exceedsViewport: boolean;
    }> = [];

    for (const box of boxes) {
      if (box instanceof HTMLElement) {
        const rect = box.getBoundingClientRect();
        const cs = window.getComputedStyle(box);
        if (rect.width > 200) { // Only show significant boxes
          results.push({
            cls: (box.className || '').toString().substring(0, 60),
            rectLeft: Math.round(rect.left),
            rectRight: Math.round(rect.right),
            rectWidth: Math.round(rect.width),
            clientWidth: box.clientWidth,
            computedWidth: cs.width,
            computedDisplay: cs.display,
            computedFlex: cs.flex,
            computedFlexShrink: cs.flexShrink,
            exceedsViewport: rect.right > vw + 1,
          });
        }
      }
    }
    return results;
  });
  console.log('[LAYOUT] Significant MUI Boxes:', JSON.stringify(editorArea, null, 2));

  console.log('[LAYOUT] Viewport width:', 1536);
});

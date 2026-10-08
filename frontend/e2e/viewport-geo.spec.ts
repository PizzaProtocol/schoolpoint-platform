import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:3001';

test('Viewport geometry diagnostic', async ({ page }) => {
  // Set viewport to 1536px wide
  await page.setViewportSize({ width: 1536, height: 900 });

  await page.goto(`${BASE}/login`);
  await page.waitForLoadState('networkidle');
  await page.locator('input').first().fill('admin@schoolpoint.local');
  await page.locator('input[type="password"]').first().fill('Qwerty123123!');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => {});
  await page.waitForLoadState('networkidle');

  // Navigate to exercise 18 edit (from user's screenshot)
  await page.goto(`${BASE}/content/exercises/18/edit`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);

  // Check if this is the right page
  const pageTitle = await page.title();
  console.log('[GEO] Page title:', pageTitle);

  // If exercise 18 doesn't exist, go to exercises list and find one with FILL_GAPS
  const currentUrl = page.url();
  console.log('[GEO] Current URL:', currentUrl);

  // 1. Viewport measurements
  const viewport = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    outerWidth: window.outerWidth,
    outerHeight: window.outerHeight,
    docClientWidth: document.documentElement.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyClientWidth: document.body.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
    visualViewportWidth: window.visualViewport?.width,
    devicePixelRatio: window.devicePixelRatio,
  }));
  console.log('[GEO] Viewport:', JSON.stringify(viewport, null, 2));

  // 2. Find elements that extend beyond viewport (getBoundingClientRect)
  const overflowingByRect = await page.evaluate(() => {
    const results: Array<{
      tag: string;
      cls: string;
      id: string;
      rectLeft: number;
      rectRight: number;
      rectWidth: number;
      computedWidth: string;
      computedMinWidth: string;
      computedMaxWidth: string;
      computedBoxSizing: string;
      computedDisplay: string;
      computedPosition: string;
      computedFlex: string;
      computedFlexBasis: string;
      computedFlexGrow: string;
      computedFlexShrink: string;
      computedOverflow: string;
      computedOverflowX: string;
      computedWhiteSpace: string;
      parentTag: string;
      parentCls: string;
    }> = [];

    const vw = window.innerWidth;
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      if (el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect();
        if (rect.left < -1 || rect.right > vw + 1 || rect.width > vw + 1) {
          const cs = window.getComputedStyle(el);
          const parent = el.parentElement;
          const pcs = parent ? window.getComputedStyle(parent) : null;
          results.push({
            tag: el.tagName,
            cls: (el.className || '').toString().substring(0, 80),
            id: el.id || '',
            rectLeft: Math.round(rect.left),
            rectRight: Math.round(rect.right),
            rectWidth: Math.round(rect.width),
            computedWidth: cs.width,
            computedMinWidth: cs.minWidth,
            computedMaxWidth: cs.maxWidth,
            computedBoxSizing: cs.boxSizing,
            computedDisplay: cs.display,
            computedPosition: cs.position,
            computedFlex: cs.flex,
            computedFlexBasis: cs.flexBasis,
            computedFlexGrow: cs.flexGrow,
            computedFlexShrink: cs.flexShrink,
            computedOverflow: cs.overflow,
            computedOverflowX: cs.overflowX,
            computedWhiteSpace: cs.whiteSpace,
            parentTag: parent?.tagName || '',
            parentCls: (parent?.className || '').toString().substring(0, 60),
          });
        }
      }
    }
    return results;
  });
  console.log('[GEO] Elements extending beyond viewport:', JSON.stringify(overflowingByRect, null, 2));

  // 3. Find the right sidebar "ОТВЕТ И ОБЪЯСНЕНИЕ" and trace ancestors
  const sidebarTrace = await page.evaluate(() => {
    // Find element containing "ОТВЕТ И ОБЪЯСНЕНИЕ"
    const allElements = document.querySelectorAll('*');
    let sidebarHeader: Element | null = null;
    for (const el of allElements) {
      if (el.textContent?.includes('ОТВЕТ И ОБЪЯСНЕНИЕ') && el.children.length === 0) {
        sidebarHeader = el;
        break;
      }
    }
    if (!sidebarHeader) return { found: false, ancestors: [] };

    // Walk up ancestors
    const ancestors: Array<{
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
      computedPosition: string;
    }> = [];

    let current: Element | null = sidebarHeader;
    while (current && current !== document.body) {
      if (current instanceof HTMLElement) {
        const rect = current.getBoundingClientRect();
        const cs = window.getComputedStyle(current);
        ancestors.push({
          tag: current.tagName,
          cls: (current.className || '').toString().substring(0, 60),
          rectLeft: Math.round(rect.left),
          rectRight: Math.round(rect.right),
          rectWidth: Math.round(rect.width),
          clientWidth: current.clientWidth,
          scrollWidth: current.scrollWidth,
          computedWidth: cs.width,
          computedMinWidth: cs.minWidth,
          computedMaxWidth: cs.maxWidth,
          computedDisplay: cs.display,
          computedFlex: cs.flex,
          computedFlexBasis: cs.flexBasis,
          computedFlexShrink: cs.flexShrink,
          computedBoxSizing: cs.boxSizing,
          computedOverflow: cs.overflow,
          computedPosition: cs.position,
        });
      }
      current = current.parentElement;
    }
    return { found: true, ancestors };
  });
  console.log('[GEO] Sidebar header trace:', JSON.stringify(sidebarTrace, null, 2));

  // 4. Find the two-column layout container
  const layoutTrace = await page.evaluate(() => {
    // Find the DialogContent which contains the two columns
    const dialogContent = document.querySelector('.MuiDialog-root .MuiDialogContent-root');
    if (!dialogContent) return { found: false };

    const children = Array.from(dialogContent.children);
    const columns = children.map((child) => {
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
          computedDisplay: cs.display,
          computedFlex: cs.flex,
          computedFlexBasis: cs.flexBasis,
          computedFlexShrink: cs.flexShrink,
          computedBoxSizing: cs.boxSizing,
          computedOverflow: cs.overflow,
        };
      }
      return null;
    }).filter(Boolean);

    const dialogContentRect = dialogContent.getBoundingClientRect();
    const dialogContentCs = window.getComputedStyle(dialogContent);

    return {
      found: true,
      dialogContent: {
        rectLeft: Math.round(dialogContentRect.left),
        rectRight: Math.round(dialogContentRect.right),
        rectWidth: Math.round(dialogContentRect.width),
        clientWidth: dialogContent.clientWidth,
        scrollWidth: dialogContent.scrollWidth,
        computedWidth: dialogContentCs.width,
        computedDisplay: dialogContentCs.display,
        computedFlex: dialogContentCs.flex,
        computedOverflow: dialogContentCs.overflow,
        computedOverflowX: dialogContentCs.overflowX,
      },
      columns,
    };
  });
  console.log('[GEO] Layout trace:', JSON.stringify(layoutTrace, null, 2));

  // 5. Check the outer dialog/paper
  const dialogTrace = await page.evaluate(() => {
    const paper = document.querySelector('.MuiDialog-root .MuiDialog-paper');
    if (!paper) return { found: false };
    const rect = paper.getBoundingClientRect();
    const cs = window.getComputedStyle(paper);
    return {
      found: true,
      rectLeft: Math.round(rect.left),
      rectRight: Math.round(rect.right),
      rectWidth: Math.round(rect.width),
      clientWidth: paper.clientWidth,
      scrollWidth: paper.scrollWidth,
      computedWidth: cs.width,
      computedMinWidth: cs.minWidth,
      computedMaxWidth: cs.maxWidth,
      computedDisplay: cs.display,
      computedFlex: cs.flex,
      computedBoxSizing: cs.boxSizing,
      computedOverflow: cs.overflow,
    };
  });
  console.log('[GEO] Dialog paper:', JSON.stringify(dialogTrace));

  // 6. Check for transforms
  const transformCheck = await page.evaluate(() => {
    const dialog = document.querySelector('.MuiDialog-root');
    if (!dialog) return null;
    const cs = window.getComputedStyle(dialog);
    return {
      transform: cs.transform,
      translate: cs.translate,
    };
  });
  console.log('[GEO] Dialog transforms:', JSON.stringify(transformCheck));

  await page.screenshot({ path: 'e2e/viewport-geo.png', fullPage: true });

  // Key assertion: no element should extend beyond viewport
  expect(overflowingByRect.length, 'No elements should extend beyond viewport').toBe(0);
});

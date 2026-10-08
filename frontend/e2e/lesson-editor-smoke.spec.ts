import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/**
 * Real-browser smoke of the Lesson Editor canvas (TEXT block interaction).
 *
 * Runs against the dev-only harness page (e2e/lesson-editor-smoke.html),
 * which mounts the REAL CanvasViewport/TextNode/editor on the real React
 * Flow surface. The document is mirrored to localStorage on every revision
 * (standing in for the autosave flush), so a reload restores text exactly
 * like a server round-trip.
 *
 * Scenario (Task 4.1):
 *   Add → Текст → type «Привет» → Escape → node keeps the text →
 *   Enter → edit again → Escape → drag node → reload → text + position kept.
 * Scenario (Task 4.3):
 *   A + B → select A → Delete → A disappears, B stays → re-add A →
 *   hover «Удалить» → A disappears → localStorage document/layout keep only
 *   B → reload → the deleted blocks never come back.
 *   Console/page errors must be 0.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';

test.describe('Lesson editor — TextNode interaction smoke', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));

    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  async function addTextBlock(page: Page) {
    await page.getByRole('button', { name: /Добавить/ }).click();
    await page.getByRole('menuitem', { name: /Текст/ }).click();
    const node = page.locator('[data-canvas-block="text"]');
    await expect(node).toBeVisible();
    // MUI Menu keeps its modal in the DOM through the close transition; wait
    // for it to unmount so it cannot swallow pointer events / drag starts.
    await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    return node;
  }

  /**
   * Add → Текст leaves the block selected and IDLE (never focused
   * automatically), so the editing session is opened explicitly — ONE click
   * inside the text area, not from the Add itself.
   */
  async function openTextEditor(page: Page, node: Locator) {
    await node.click();
    const editable = page.locator('[contenteditable="true"]');
    await expect(editable).toHaveCount(1);
    return editable;
  }

  test('Add → Текст keeps the block selected and idle; one click opens the editor', async ({ page }) => {
    const node = await addTextBlock(page);
    // No forced editing after Add: the block is draggable on the canvas.
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    await expect(node).toContainText('Введите текст…');

    // The block is born as a real block: the canonical initial size is stored
    // in the layout overlay and the rendered box is well past the old
    // one-line-input size (asserted as a floor — the harness may apply a zoom).
    const seededLayout = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (raw == null) return null;
      return Object.values(JSON.parse(raw) as Record<string, { width?: number; height?: number }>)[0] ?? null;
    }, STORAGE_LAYOUT_KEY);
    expect(seededLayout?.width).toBeGreaterThanOrEqual(320);
    expect(seededLayout?.height).toBeGreaterThanOrEqual(120);
    const box = (await node.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(300);
    expect(box.height).toBeGreaterThanOrEqual(110);

    const editable = await openTextEditor(page, node);

    // editor has the focus (caret inside), user can type immediately
    expect(
      await page.evaluate(() => {
        const el = document.querySelector('[contenteditable="true"]');
        return el != null && document.activeElement === el;
      }),
    ).toBe(true);

    // placeholder «Введите текст…» is active inside the editor
    expect(await editable.getAttribute('data-placeholder')).toBe('Введите текст…');
    expect(await editable.getAttribute('data-empty')).toBe('true');
    expect(
      await editable.evaluate((el) => getComputedStyle(el, '::before').content),
    ).toContain('Введите текст…');

    // typing lands in the document
    await page.keyboard.type('Привет', { delay: 30 });
    await expect
      .poll(async () =>
        page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), STORAGE_DOCUMENT_KEY),
      )
      .toMatchObject({ schemaVersion: 1 });

    await expect(node).toContainText('Привет');
    expect(
      await page.evaluate((key) => {
        const payload = JSON.parse(localStorage.getItem(key) ?? '{}') as {
          blocks?: { data?: { children?: { children?: { text?: string }[] }[] } }[];
        };
        return payload.blocks?.[0]?.data?.children?.[0]?.children?.[0]?.text ?? '';
      }, STORAGE_DOCUMENT_KEY),
    ).toBe('Привет');
  });

  test('Escape exits editing without deleting the node or closing the editor', async ({ page }) => {
    const node = await addTextBlock(page);
    await openTextEditor(page, node);
    await page.keyboard.type('Привет', { delay: 30 });
    await page.keyboard.press('Escape');

    // editing state cleared, editor unmounted
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    // node kept with its text (static preview)
    await expect(node).toContainText('Привет');
    // canvas surface (and its controls) still present — editor not closed
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible();
    expect(await page.locator('.react-flow').count()).toBe(1);
    // focus returned to the canvas surface, not into the editor
    const focusOnCanvas = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el != null && el.querySelector('[contenteditable="true"]') == null;
    });
    expect(focusOnCanvas).toBe(true);
  });

  test('Enter re-enters editing of the selected node; editing again + Escape keeps edits', async ({ page }) => {
    const node = await addTextBlock(page);
    await openTextEditor(page, node);
    await page.keyboard.type('Привет', { delay: 30 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);

    await page.keyboard.press('Enter');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    expect(
      await page.evaluate(() => {
        const el = document.querySelector('[contenteditable="true"]');
        return el != null && document.activeElement === el;
      }),
    ).toBe(true);

    // edit the text further
    const editable = page.locator('[contenteditable="true"]');
    await editable.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await page.keyboard.press('End');
    await page.keyboard.type(' мир', { delay: 30 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    await expect(node).toContainText('Привет мир');
  });

  test('Cmd/Ctrl+A inside the editor selects text, Delete inside deletes text only', async ({ page }) => {
    const node = await addTextBlock(page);
    await openTextEditor(page, node);
    await page.keyboard.type('Привет', { delay: 30 });

    // select all inside the editor
    await page.locator('[contenteditable="true"]').evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    // Cmd/Ctrl+A must not be intercepted (text stays selected, node intact)
    await page.keyboard.press('Meta+a');
    const selectionText = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    expect(selectionText).toBe('Привет');
    expect(await page.locator('[data-canvas-block="text"]').count()).toBe(1);

    // Delete inside the editor removes the text, never the node
    await page.keyboard.press('Delete');
    await expect(page.locator('[data-canvas-block="text"]')).toHaveCount(1);
    expect(
      await page.evaluate((key) => {
        const payload = JSON.parse(localStorage.getItem(key) ?? '{}') as {
          blocks?: { data?: { children?: { children?: { text?: string }[] }[] } }[];
        };
        const text = payload.blocks?.[0]?.data?.children?.[0]?.children?.[0]?.text ?? '';
        return text;
      }, STORAGE_DOCUMENT_KEY),
    ).not.toContain('Привет');
  });

  test('one click re-enters editing of the node after Escape', async ({ page }) => {
    const node = await addTextBlock(page);
    await openTextEditor(page, node);
    await page.keyboard.type('Привет', { delay: 30 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);

    await node.click();
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    expect(
      await page.evaluate(() => {
        const el = document.querySelector('[contenteditable="true"]');
        return el != null && document.activeElement === el;
      }),
    ).toBe(true);
    await expect(page.locator('[contenteditable="true"]')).toContainText('Привет');
  });

  test('drag moves the node without entering editing; reload restores text and position', async ({ page }) => {
    const node = await addTextBlock(page);
    await openTextEditor(page, node);
    await page.keyboard.type('Привет', { delay: 30 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);

    const before = await node.boundingBox();
    expect(before).not.toBeNull();

    // real mouse drag on the node
    const startX = before!.x + before!.width / 2;
    const startY = before!.y + before!.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 180, startY + 120, { steps: 12 });
    await page.mouse.up();

    // position persisted in the layout overlay
    await expect
      .poll(async () => page.evaluate((key) => localStorage.getItem(key), STORAGE_LAYOUT_KEY))
      .not.toBeNull();
    const savedLayout = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, { x: number; y: number }>;
      return Object.values(map)[0] ?? null;
    }, STORAGE_LAYOUT_KEY);
    expect(savedLayout).not.toBeNull();
    expect(savedLayout!.x).toBeGreaterThan(before!.x + 80);
    expect(savedLayout!.y).toBeGreaterThan(before!.y + 60);
    // dragging must not start editing
    expect(await page.locator('[contenteditable="true"]').count()).toBe(0);

    // reload: text and position survive
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    const restoredNode = page.locator('[data-canvas-block="text"]');
    await expect(restoredNode).toHaveCount(1);
    await expect(restoredNode).toContainText('Привет');
    const restoredLayout = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, { x: number; y: number }>;
      return Object.values(map)[0] ?? null;
    }, STORAGE_LAYOUT_KEY);
    expect(restoredLayout).toEqual(savedLayout);
    // restored node renders the static preview, not an open editor
    expect(await page.locator('[contenteditable="true"]').count()).toBe(0);
  });

  test('a fresh TEXT block is draggable straight after Add, and still draggable while editing', async ({ page }) => {
    const node = await addTextBlock(page);

    // 1. A new block is idle and never swallows the canvas gesture: a real
    //    mouse drag on it (over its UI-only placeholder) moves the block.
    const before = await node.boundingBox();
    expect(before).not.toBeNull();
    await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2);
    await page.mouse.down();
    await page.mouse.move(before!.x + before!.width / 2 + 160, before!.y + before!.height / 2 + 90, { steps: 12 });
    await page.mouse.up();
    const afterFirstDrag = await node.boundingBox();
    expect(afterFirstDrag!.x).toBeGreaterThan(before!.x + 80);
    expect(afterFirstDrag!.y).toBeGreaterThan(before!.y + 40);
    // dragging a fresh block must not open the editor
    expect(await page.locator('[contenteditable="true"]').count()).toBe(0);

    // 2. The editing session can be opened, typed into, and the block can be
    //    moved through the move grip WITHOUT leaving the session.
    await node.click();
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    await page.keyboard.type('Текст', { delay: 30 });

    const grip = node.locator('[data-testid="text-node-move-handle"]');
    await expect(grip).toBeVisible();
    const gripBox = await grip.boundingBox();
    expect(gripBox).not.toBeNull();
    const beforeGripDrag = await node.boundingBox();
    await page.mouse.move(gripBox!.x + gripBox!.width / 2, gripBox!.y + gripBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(gripBox!.x + gripBox!.width / 2 + 120, gripBox!.y + gripBox!.height / 2 + 70, {
      steps: 12,
    });
    await page.mouse.up();

    // moved, and the editing session survived the move
    const afterGripDrag = await node.boundingBox();
    expect(afterGripDrag!.x).toBeGreaterThan(beforeGripDrag!.x + 60);
    expect(afterGripDrag!.y).toBeGreaterThan(beforeGripDrag!.y + 30);
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    await expect(node).toContainText('Текст');

    // 3. A press on the TEXT itself never becomes a node drag (the caret stays
    //    in the text and the position is unchanged).
    const beforeTextPress = await node.boundingBox();
    await page.keyboard.type('!', { delay: 30 });
    const text = page.locator('[contenteditable="true"]');
    const textBox = (await text.boundingBox())!;
    await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(textBox.x + textBox.width / 2 + 200, textBox.y + textBox.height / 2 + 140, { steps: 12 });
    await page.mouse.up();
    const afterTextPress = await node.boundingBox();
    expect(Math.abs(afterTextPress!.x - beforeTextPress!.x)).toBeLessThan(5);
    expect(Math.abs(afterTextPress!.y - beforeTextPress!.y)).toBeLessThan(5);
    await expect(node).toContainText('Текст!');
  });

  test('Delete removes the selected node; hover «Удалить» removes the node; deleted blocks never return', async ({
    page,
  }) => {
    const textNodes = page.locator('[data-canvas-block="text"]');

    /** Add → Текст and wait until the canvas holds exactly `expectedCount` nodes. */
    async function addText(expectedCount: number): Promise<void> {
      await page.getByRole('button', { name: /Добавить/ }).click();
      await page.getByRole('menuitem', { name: /Текст/ }).click();
      await expect(textNodes).toHaveCount(expectedCount);
      await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
    }

    // TEXT A: add, type, Escape, drag aside so the next block does not overlap it
    await addText(1);
    // pin the locator while A is the only node (document order → first)
    const nodeA = textNodes.first();
    await nodeA.click();
    await page.keyboard.type('Блок A', { delay: 20 });
    await page.keyboard.press('Escape');
    // Drag clear of the centre by the block's OWN width: a fixed pixel delta
    // does not separate two block-sized nodes any more.
    const boxA = await nodeA.boundingBox();
    expect(boxA).not.toBeNull();
    const awayX = boxA!.width + 120;
    await page.mouse.move(boxA!.x + boxA!.width / 2, boxA!.y + boxA!.height / 2);
    await page.mouse.down();
    await page.mouse.move(boxA!.x + boxA!.width / 2 + awayX, boxA!.y + boxA!.height / 2 + 120, { steps: 12 });
    await page.mouse.up();
    const afterDrag = await nodeA.boundingBox();
    expect(afterDrag!.x).toBeGreaterThan(boxA!.x + awayX * 0.75);
    expect(afterDrag!.y).toBeGreaterThan(boxA!.y + 80);

    // TEXT B at the center
    await addText(2);
    await textNodes.last().click();
    await page.keyboard.type('Блок B', { delay: 20 });
    await page.keyboard.press('Escape');
    await expect(textNodes).toHaveCount(2);

    // 1) keyboard: click A (opens the editor) → Escape → Delete → A disappears
    await textNodes.first().click();
    await page.keyboard.press('Escape');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    await page.keyboard.press('Delete');
    await expect(textNodes).toHaveCount(1);
    await expect(textNodes).toContainText('Блок B');
    await expect(textNodes).not.toContainText('Блок A');

    // stored document (the autosave mirror standing in for PUT) has only B
    await expect
      .poll(async () =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          if (!raw) return null;
          const payload = JSON.parse(raw) as { blocks?: { data?: { children?: { children?: { text?: string }[] }[] } }[] };
          return payload.blocks?.length ?? 0;
        }, STORAGE_DOCUMENT_KEY),
      )
      .toBe(1);

    // no orphan layout for A
    const layoutIdsAfterKeyboard = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? [] : Object.keys(JSON.parse(raw) as Record<string, unknown>);
    }, STORAGE_LAYOUT_KEY);
    expect(layoutIdsAfterKeyboard).toHaveLength(1);

    // 2) hover: re-add TEXT A → hover node → «Удалить» → A disappears
    await addText(2);
    await page.keyboard.press('Escape');
    await expect(textNodes).toHaveCount(2);
    // the fresh node is last in document order; it overlaps B at the center,
    // but being rendered last it is the topmost element under the pointer
    const nodeA2 = textNodes.last();

    // Move it clear of B: with block-sized nodes the top-right corner (where
    // the floating «Удалить» button sits) would otherwise be covered by the
    // overlapping node B — a user has to move B away first, too.
    const boxA2 = (await nodeA2.boundingBox())!;
    await page.mouse.move(boxA2.x + boxA2.width / 2, boxA2.y + boxA2.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      boxA2.x + boxA2.width / 2 - (boxA2.width + 120),
      boxA2.y + boxA2.height / 2 - 120,
      { steps: 12 },
    );
    await page.mouse.up();
    // park the pointer on empty canvas: the drag leaves it hovering the node,
    // which would reveal the «Удалить» button before the hover step below
    const vp = page.viewportSize()!;
    await page.mouse.move(4, vp.height - 4);

    const deleteButton = nodeA2.getByRole('button', { name: 'Удалить' });
    await expect(deleteButton).toHaveCount(1);
    // hidden until hover (opacity 0), revealed on node hover
    await expect.poll(() => deleteButton.evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
    await nodeA2.hover();
    await expect.poll(() => deleteButton.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    // tooltip «Удалить» opens on the button hover
    await deleteButton.hover();
    await expect(page.getByRole('tooltip')).toContainText('Удалить');
    await deleteButton.click();
    await expect(textNodes).toHaveCount(1);
    await expect(textNodes).toContainText('Блок B');

    // stored document has only B; layout has only B
    expect(
      await page.evaluate((key) => {
        const raw = localStorage.getItem(key);
        return raw == null ? null : (JSON.parse(raw) as { blocks?: unknown[] }).blocks?.length;
      }, STORAGE_DOCUMENT_KEY),
    ).toBe(1);
    const layoutIdsAfterHover = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw == null ? [] : Object.keys(JSON.parse(raw) as Record<string, unknown>);
    }, STORAGE_LAYOUT_KEY);
    expect(layoutIdsAfterHover).toHaveLength(1);

    // 3) reload: the deleted blocks never come back
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
    await expect(textNodes).toHaveCount(1);
    await expect(textNodes).toContainText('Блок B');
    await expect(textNodes).not.toContainText('Блок A');
    expect(await page.locator('[contenteditable="true"]').count()).toBe(0);
  });

  test('two TEXT blocks move independently: dragging one never moves the other, even while the other is selected', async ({
    page,
  }) => {
    const textNodes = page.locator('[data-canvas-block="text"]');

    async function addText(expectedCount: number): Promise<{ id: string; node: ReturnType<Page['locator']> }> {
      await page.getByRole('button', { name: /Добавить/ }).click();
      await page.getByRole('menuitem', { name: /Текст/ }).click();
      await expect(textNodes).toHaveCount(expectedCount);
      await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
      const node = expectedCount === 1 ? textNodes.first() : textNodes.last();
      const id = (await node.getAttribute('data-block-id'))!;
      return { id, node };
    }

    /**
     * Drag a node by (dx, dy) screen px from a point that is PROVABLY inside
     * that node (topmost hit test). Block-sized nodes can stick out of the
     * harness viewport or overlap a neighbour, and a press on the pane would
     * pan the canvas instead of moving the block — which would silently turn
     * this test into a viewport test.
     */
    async function dragBy(node: ReturnType<Page['locator']>, dx: number, dy: number): Promise<void> {
      const grab = await node.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const candidates = [
          [0.5, 0.5],
          [0.25, 0.25],
          [0.75, 0.25],
          [0.25, 0.75],
          [0.75, 0.75],
        ];
        for (const [fx, fy] of candidates) {
          const x = r.x + r.width * fx;
          const y = r.y + r.height * fy;
          const hit = document.elementFromPoint(x, y);
          if (hit != null && (hit === el || el.contains(hit))) return { x, y };
        }
        return null;
      });
      expect(grab, 'node must be reachable (not fully covered by another block)').not.toBeNull();
      await page.mouse.move(grab!.x, grab!.y);
      await page.mouse.down();
      await page.mouse.move(grab!.x + dx, grab!.y + dy, { steps: 12 });
      await page.mouse.up();
    }

    /** React Flow's own flow-space transform of a node (pan/zoom independent). */
    async function nodeTransform(node: ReturnType<Page['locator']>): Promise<string> {
      return node.evaluate((el) => el.style.transform);
    }

    async function blockPosition(blockId: string): Promise<{ x: number; y: number } | null> {
      return page.evaluate(
        ([key, id]) => {
          const raw = localStorage.getItem(key);
          if (raw == null) return null;
          const map = JSON.parse(raw) as Record<string, { x: number; y: number }>;
          return map[id] ?? null;
        },
        [STORAGE_LAYOUT_KEY, blockId] as const,
      );
    }

    // TEXT A: type, Escape, drag far away from the center.
    const a = await addText(1);
    await a.node.click();
    await page.keyboard.type('А', { delay: 20 });
    await page.keyboard.press('Escape');
    // Clear of the centre by the block's own width (screen px): a fixed delta
    // would leave the two block-sized nodes overlapping.
    const aBoxStart = (await a.node.boundingBox())!;
    await dragBy(a.node, aBoxStart.width + 120, 120);
    const aBefore = await blockPosition(a.id);
    expect(aBefore).not.toBeNull();

    // TEXT B lands at the viewport center. Adding it selects B in the editor
    // store (insertBlockAt) — the exact state that used to make React Flow
    // collect the selected B into A's drag and move B with A.
    const b = await addText(2);
    await b.node.click();
    await page.keyboard.type('Б', { delay: 20 });
    await page.keyboard.press('Escape');

    const bBefore = await blockPosition(b.id);
    expect(bBefore).not.toBeNull();

    // Drag A again. A must move; B must keep its exact position and its
    // stored layout must remain untouched. (The harness viewport may apply a
    // zoom factor, so assert direction + magnitude, not exact deltas.)
    const boxB = await b.node.boundingBox();
    const transformBBefore = await nodeTransform(b.node);
    await dragBy(a.node, 60, 40);

    await expect
      .poll(async () => blockPosition(a.id))
      .toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
    const aAfter = await blockPosition(a.id);
    // Direction + a real flow-space delta; the screen→flow ratio depends on
    // the harness zoom, so no exact pixel expectation here.
    expect(aAfter!.x).toBeGreaterThan(aBefore!.x + 10);
    expect(aAfter!.y).toBeGreaterThan(aBefore!.y + 5);
    expect(await blockPosition(b.id)).toEqual(bBefore);
    // B's rendered FLOW transform did not change either (screen boxes are not
    // a valid invariant here: dragging a block-sized node auto-pans the canvas).
    expect(await nodeTransform(b.node)).toBe(transformBBefore);

    // Drag B toward A: only B moves, A keeps its exact stored position.
    const aBox = await a.node.boundingBox();
    await dragBy(b.node, aBox!.x - boxB!.x, aBox!.y - boxB!.y + 120);
    expect(await blockPosition(a.id)).toEqual(aAfter);
    const bAfter = await blockPosition(b.id);
    expect(bAfter!.x).toBeGreaterThan(bBefore!.x + 10);
    expect(bAfter!.y).toBeGreaterThan(bBefore!.y + 10);
  });

  test('Task 4.2.1: two nodes at fixed positions drag strictly independently (byte-identical untouched node, refresh persists both)', async ({
    page,
  }) => {
    const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    /** Seed a document with two TEXT blocks and the exact fixed layouts. */
    async function seed(posA: { x: number; y: number }, posB: { x: number; y: number }): Promise<void> {
      await page.evaluate(
        ([a, b, pa, pb, docKey, layoutKey]) => {
          localStorage.clear();
          const doc = {
            schemaVersion: 1,
            blocks: [
              { id: a, type: 'TEXT', version: 1, data: { children: [{ type: 'paragraph', children: [{ type: 'text', text: 'AAA' }] }] } },
              { id: b, type: 'TEXT', version: 1, data: { children: [{ type: 'paragraph', children: [{ type: 'text', text: 'BBB' }] }] } },
            ],
          };
          localStorage.setItem(docKey, JSON.stringify(doc));
          localStorage.setItem(layoutKey, JSON.stringify({ [a]: pa, [b]: pb }));
        },
        [A, B, posA, posB, STORAGE_DOCUMENT_KEY, STORAGE_LAYOUT_KEY] as const,
      );
      await page.reload();
      await expect(page.locator(`.react-flow__node[data-id="${A}"]`)).toBeVisible({ timeout: 15000 });
      await expect(page.locator(`.react-flow__node[data-id="${B}"]`)).toBeVisible();
    }

    /** Actual rendered flow coordinates of a node (parsed from the transform). */
    async function flowPos(blockId: string): Promise<{ x: number; y: number } | null> {
      return page.evaluate(
        (elId) => {
          const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${elId}"]`);
          if (!el) return null;
          const m = el.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/);
          return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
        },
        blockId,
      );
    }

    async function dragBy(blockId: string, dx: number, dy: number): Promise<void> {
      const el = page.locator(`.react-flow__node[data-id="${blockId}"]`);
      const box = await el.boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
      await page.mouse.down();
      await page.mouse.move(box!.x + box!.width / 2 + dx, box!.y + box!.height / 2 + dy, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(300);
    }

    // A=(100,100), B=(500,300) — exact, non-overlapping.
    await seed({ x: 100, y: 100 }, { x: 500, y: 300 });
    expect(await flowPos(A)).toEqual({ x: 100, y: 100 });
    expect(await flowPos(B)).toEqual({ x: 500, y: 300 });

    // 1) select A by click, then drag B: B moves, A stays byte-identical.
    await page.locator(`.react-flow__node[data-id="${A}"]`).click();
    await page.waitForTimeout(150);
    await dragBy(B, 120, 80);
    const aAfterDragB = await flowPos(A);
    const bAfterDragB = await flowPos(B);
    expect(aAfterDragB).toEqual({ x: 100, y: 100 });
    expect(bAfterDragB!.x).toBeGreaterThan(500 + 60);
    expect(bAfterDragB!.y).toBeGreaterThan(300 + 40);

    // 2) select B by click, then drag A: A moves, B stays byte-identical.
    await page.locator(`.react-flow__node[data-id="${B}"]`).click();
    await page.waitForTimeout(150);
    await dragBy(A, -80, -40);
    const aAfterDragA = await flowPos(A);
    const bAfterDragA = await flowPos(B);
    expect(bAfterDragA).toEqual(bAfterDragB);
    expect(aAfterDragA!.x).toBeLessThan(100 - 40);
    expect(aAfterDragA!.y).toBeLessThan(100 - 20);

    // 3) drag a node while the other is selected, without clicking first.
    //    A is the currently selected block — drag B directly.
    await dragBy(B, 60, 40);
    const aAfterDragB2 = await flowPos(A);
    const bAfterDragB2 = await flowPos(B);
    expect(aAfterDragB2).toEqual(aAfterDragA);
    expect(bAfterDragB2!.x).toBeGreaterThan(bAfterDragA!.x + 30);
    expect(bAfterDragB2!.y).toBeGreaterThan(bAfterDragA!.y + 20);

    // 4) click A → click B → drag B: only B moves again.
    await page.locator(`.react-flow__node[data-id="${A}"]`).click();
    await page.locator(`.react-flow__node[data-id="${B}"]`).click();
    await page.waitForTimeout(150);
    await dragBy(B, 40, 20);
    const aAfterClickSeq = await flowPos(A);
    const bAfterClickSeq = await flowPos(B);
    expect(aAfterClickSeq).toEqual(aAfterDragA);
    expect(bAfterClickSeq!.x).toBeGreaterThan(bAfterDragB2!.x + 20);
    expect(bAfterClickSeq!.y).toBeGreaterThan(bAfterDragB2!.y + 10);

    // 5) refresh: both final positions are restored independently.
    await page.reload();
    await expect(page.locator(`.react-flow__node[data-id="${A}"]`)).toBeVisible({ timeout: 15000 });
    expect(await flowPos(A)).toEqual(aAfterClickSeq);
    expect(await flowPos(B)).toEqual(bAfterClickSeq);
  });
});
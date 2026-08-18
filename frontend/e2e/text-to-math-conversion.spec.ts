import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Real-browser E2E of the TEXT → MATH conversion (Σ button).
 *
 * Runs against the dev-only harness page (e2e/lesson-editor-smoke.html), which
 * mounts the REAL CanvasViewport/TextNode/MathNode on the real React Flow
 * surface. The document is mirrored to localStorage on every revision change
 * (standing in for the autosave flush), so a reload restores the document
 * exactly like a server round-trip — the harness's documented contract.
 * Layout (block positions) lives in the localStorage blockLayout overlay
 * (`sp.lesson-editor.layout.v1.<lessonId>`), NOT in the document.
 *
 * Full scenario (Task 6):
 *   TEXT → select «7 + 5 = 12» → Σ → separate MATH block → move →
 *   edit (7 + 5 = 13) → autosave flush → reload → layout persists.
 *
 * Negative matrix: plain-text selection, link selection, cross-paragraph
 * selection, collapsed selection — Σ must be disabled.
 *
 * The document mirror write counter (window.__docWrites) is injected via
 * addInitScript (page-level instrumentation, no app changes) to prove the
 * conversion commits exactly ONE revision and a drag commits NONE.
 */

const STORAGE_DOCUMENT_KEY = 'sp.lesson-editor.smoke.document.v1';
const STORAGE_LAYOUT_KEY = 'sp.lesson-editor.layout.v1.424242';

const TEXT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MATH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const SENTENCE = 'Решим пример: 7 + 5 = 12. После этого продолжим объяснение.';

/** Seed the document + layout mirror and reload the harness. */
async function seed(page: Page, blocks: unknown[], layout: Record<string, { x: number; y: number }>): Promise<void> {
  await page.evaluate(
    ([docKey, layoutKey, docBlocks, layoutMap]) => {
      localStorage.clear();
      localStorage.setItem(docKey, JSON.stringify({ schemaVersion: 1, blocks: docBlocks }));
      localStorage.setItem(layoutKey, JSON.stringify(layoutMap));
    },
    [STORAGE_DOCUMENT_KEY, STORAGE_LAYOUT_KEY, blocks, layout] as const,
  );
  await page.reload();
  await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
}

async function addTextBlock(page: Page): Promise<ReturnType<Page['locator']>> {
  await page.getByRole('button', { name: /Добавить/ }).click();
  await page.getByRole('menuitem', { name: /Текст/ }).click();
  const node = page.locator('[data-canvas-block="text"]');
  await expect(node).toBeVisible();
  await expect(page.locator('.MuiPopover-root, .MuiMenu-root')).toHaveCount(0, { timeout: 5000 });
  return node;
}

/** Place the browser selection on the first text run containing `marker`. */
async function selectText(page: Page, marker: string): Promise<void> {
  await page.evaluate((m) => {
    const editor = document.querySelector('[contenteditable="true"]');
    if (!editor) throw new Error('editor is not open');
    const visit = (node: Node): Text | null => {
      if (node.nodeType === Node.TEXT_NODE && (node as Text).data.includes(m)) return node as Text;
      for (const child of Array.from(node.childNodes)) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    const text = visit(editor);
    if (!text) throw new Error(`marker "${m}" not found in ${editor.innerHTML}`);
    const start = text.data.indexOf(m);
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + m.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, marker);
}

/** Parse the persisted document mirror (the autosave-flush stand-in). */
async function mirroredBlocks(page: Page): Promise<unknown[]> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const payload = JSON.parse(raw) as { blocks?: unknown[] };
    return payload.blocks ?? [];
  }, STORAGE_DOCUMENT_KEY);
}

/** Renderer coordinates of a node (parsed from the React Flow transform). */
async function flowPos(page: Page, blockId: string): Promise<{ x: number; y: number } | null> {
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

async function layoutOf(page: Page, blockId: string): Promise<{ x: number; y: number } | null> {
  return page.evaluate(
    ([key, id]) => {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, { x: number; y: number }>;
      return map[id] ?? null;
    },
    [STORAGE_LAYOUT_KEY, blockId] as const,
  );
}

async function docWrites(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __docWrites?: number }).__docWrites ?? 0);
}

/** Computed color of the text run containing `marker` inside `node` (or null). */
async function runColorIn(page: Page, node: ReturnType<Page['locator']>, marker: string): Promise<string | null> {
  return node.evaluate((el, m) => {
    const visit = (node: Node): Text | null => {
      if (node.nodeType === Node.TEXT_NODE && (node as Text).data.includes(m)) return node as Text;
      for (const child of Array.from(node.childNodes)) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    const text = visit(el);
    if (!text) return null;
    let current: HTMLElement | null = text.parentElement;
    while (current != null && current !== el) {
      const color = getComputedStyle(current).color;
      if (color !== 'rgb(0, 0, 0)' && color !== '') return color;
      current = current.parentElement;
    }
    return null;
  }, marker);
}

test.describe('Lesson editor — TEXT → MATH conversion (Σ) full scenario', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err}`));
    await page.addInitScript((docKey) => {
      const original = Storage.prototype.setItem;
      (window as unknown as { __docWrites?: number }).__docWrites = 0;
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        if (key === docKey) {
          const counter = window as unknown as { __docWrites?: number };
          counter.__docWrites = (counter.__docWrites ?? 0) + 1;
        }
        return original.call(this, key, value);
      };
    }, STORAGE_DOCUMENT_KEY);

    await page.goto('/e2e/lesson-editor-smoke.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });
  });

  test.afterEach(async () => {
    expect(consoleErrors, 'console/page errors must be 0').toEqual([]);
  });

  test('TEXT → Σ → MATH: expression extracted, surroundings + marks kept, unique id, editor opens, single revision', async ({
    page,
  }) => {
    const textNode = await addTextBlock(page);
    const textId = (await textNode.getAttribute('data-block-id'))!;
    await page.keyboard.type(SENTENCE, { delay: 10 });

    // 1) paint «После» red via the real picker (mark-preservation probe).
    await selectText(page, 'После');
    await page.getByRole('button', { name: 'Цвет текста' }).click();
    await page.getByRole('button', { name: 'Цвет #FF0000' }).click();
    await expect.poll(() => runColorIn(page, textNode, 'После')).toBe('rgb(255, 0, 0)');

    // 2) select the math expression inside the current TEXT.
    const textPosBefore = await flowPos(page, textId);
    await selectText(page, '7 + 5 = 12');
    expect(
      await page.evaluate(() => {
        const sel = window.getSelection();
        const editor = document.querySelector('[contenteditable="true"]');
        return (
          editor != null &&
          sel != null &&
          !sel.isCollapsed &&
          sel.anchorNode != null &&
          editor.contains(sel.anchorNode) &&
          sel.toString() === '7 + 5 = 12'
        );
      }),
    ).toBe(true);

    // 3) toolbar visible; Σ present and enabled; no QUOTE/CALLOUT/HEADING.
    await expect(page.getByRole('button', { name: 'Цвет текста' })).toBeVisible();
    const sigma = page.getByRole('button', { name: 'Преобразовать в формулу' });
    await expect(sigma).toBeVisible();
    await expect(sigma).toBeEnabled();
    expect(await page.locator('[data-canvas-block="quote"], [data-canvas-block="callout"], [data-canvas-block="heading"]').count()).toBe(0);

    // 4) convert: exactly one revision write, one MATH block.
    const writesBefore = await docWrites(page);
    const mirrorBefore = await mirroredBlocks(page);
    await sigma.click();
    await expect.poll(() => docWrites(page)).toBe(writesBefore + 1);

    const blocks = await mirroredBlocks(page);
    expect(blocks).toHaveLength(2);
    const textBlock = blocks[0] as {
      id: string;
      type: string;
      data: { children: { type: string; children: { type: string; text?: string; marks?: unknown[] }[] }[] };
    };
    const mathBlock = blocks[1] as { id: string; type: string; data: { latex: string } };
    expect(textBlock.type).toBe('TEXT');
    expect(mathBlock.type).toBe('MATH');
    expect(mathBlock.data.latex).toBe('7+5=12');
    expect(mathBlock.id).not.toBe(textBlock.id);

    // surroundings preserved (before + after), red mark survived the split;
    // the after-part is split into runs by the red mark, so assert per-run
    const text = JSON.stringify(textBlock.data.children);
    expect(text).toContain('Решим пример: ');
    expect(text).toContain('. ');
    expect(text).toContain(' этого продолжим объяснение.');
    const beforeIdx = text.indexOf('Решим пример: ');
    const afterIdx = text.indexOf(' этого продолжим объяснение.');
    expect(beforeIdx).toBeGreaterThan(-1);
    expect(afterIdx).toBeGreaterThan(beforeIdx);
    expect(text).not.toContain('7 + 5 = 12');
    expect(text).toContain('textColor');
    expect(blocks).not.toEqual(mirrorBefore);

    // 5) canvas: TEXT keeps surroundings (red run still red), no expression;
    //    MATH node rendered with its own id; LaTeX editor opened by focusBlock.
    await expect(textNode).not.toContainText('7 + 5 = 12');
    await expect(textNode).toContainText('Решим пример: ');
    await expect(textNode).toContainText('После этого продолжим объяснение.');
    await expect.poll(() => runColorIn(page, textNode, 'После')).toBe('rgb(255, 0, 0)');
    await expect(textNode).toHaveCount(1);

    const mathNode = page.locator('[data-canvas-block="math"]');
    await expect(mathNode).toHaveCount(1);
    const mathId = (await mathNode.getAttribute('data-block-id'))!;
    expect(mathId).not.toBe(textId);

    // the fresh MATH is focused → its dedicated LaTeX editor is open
    await expect(page.getByLabel('Математическое выражение (LaTeX)')).toBeVisible();
    await expect(page.getByLabel('Математическое выражение (LaTeX)').locator('textarea:not([aria-hidden])')).toHaveValue('7+5=12');

    // 6) conversion itself must not move the TEXT node.
    expect(await flowPos(page, textId)).toEqual(textPosBefore);
    // layout overlay has a dedicated slot for the MATH id immediately
    const layout = await layoutOf(page, mathId);
    expect(layout).not.toBeNull();
  });

  test('Σ stays disabled for plain text, link, cross-paragraph and collapsed selections', async ({ page }) => {
    const sigma = page.getByRole('button', { name: 'Преобразовать в формулу' });

    // A) plain (non-math) text: enabled for math, disabled for letters
    await addTextBlock(page);
    await page.keyboard.type('Решим пример: 7 + 5 = 12', { delay: 10 });
    await selectText(page, '7 + 5 = 12');
    await expect(sigma).toBeEnabled();
    await selectText(page, 'Решим пример');
    await expect(sigma).toBeDisabled();

    // D) collapsed selection (caret) disables Σ
    await page.keyboard.press('End');
    await expect(sigma).toBeDisabled();
    await page.keyboard.press('Escape');

    // B) selection inside a link: Σ must stay disabled
    await seed(page, [
      {
        id: TEXT_ID,
        type: 'TEXT',
        version: 1,
        data: {
          children: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Обычный 1+2 текст и ' },
                { type: 'link', url: 'https://x.example', children: [{ type: 'text', text: 'ссылка' }] },
                { type: 'text', text: ' здесь' },
              ],
            },
          ],
        },
      },
    ], {});
    const textNode = page.locator('[data-canvas-block="text"]');
    await textNode.dblclick();
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    await selectText(page, '1+2');
    await expect(sigma).toBeEnabled();
    await selectText(page, 'ссылка');
    await expect(sigma).toBeDisabled();
    await page.keyboard.press('Escape');

    // C) selection spanning two paragraphs: Σ must stay disabled
    await seed(page, [
      {
        id: TEXT_ID,
        type: 'TEXT',
        version: 1,
        data: {
          children: [
            { type: 'paragraph', children: [{ type: 'text', text: 'Первая 1+2' }] },
            { type: 'paragraph', children: [{ type: 'text', text: 'Вторая строка' }] },
          ],
        },
      },
    ], {});
    await page.locator('[data-canvas-block="text"]').dblclick();
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    await selectText(page, '1+2');
    await expect(sigma).toBeEnabled();
    await page.evaluate(() => {
      const editor = document.querySelector('[contenteditable="true"]')!;
      const paragraphs = Array.from(editor.querySelectorAll('p'));
      if (paragraphs.length < 2) throw new Error('expected two paragraphs');
      const firstText = (paragraphs[0].firstChild as Text) ?? paragraphs[0].childNodes[0];
      const lastText = (paragraphs[1].lastChild as Text) ?? paragraphs[1].childNodes[paragraphs[1].childNodes.length - 1];
      const range = document.createRange();
      range.setStart(firstText as Node, 0);
      range.setEnd(lastText as Node, (lastText as Text).data.length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await expect(sigma).toBeDisabled();
  });

  test('MATH editing: 7 + 5 = 12 → 7 + 5 = 13, KaTeX preview updates, mirror flush', async ({ page }) => {
    await seed(page, [
      {
        id: TEXT_ID,
        type: 'TEXT',
        version: 1,
        data: { children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Решим пример: ' }] }] },
      },
      { id: MATH_ID, type: 'MATH', version: 1, data: { latex: '7+5=12' } },
    ], { [TEXT_ID]: { x: 100, y: 100 }, [MATH_ID]: { x: 500, y: 300 } });

    const mathNode = page.locator('[data-canvas-block="math"]');
    await expect(mathNode).toHaveCount(1);
    await expect(mathNode).toContainText('12');

    // select → double click opens the dedicated LaTeX editor
    // (a human pause between select and dblclick: the rapid-press window of
    //  the canvas double-click-to-edit detection is a shared TEXT/MATH quirk)
    await mathNode.click();
    await page.waitForTimeout(600);
    await mathNode.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)').locator('textarea:not([aria-hidden])');
    await expect(input).toBeVisible();
    await expect(input).toHaveValue('7+5=12');

    // edit to a new formula; every keystroke is live-committed (mirror flush)
    await input.click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.type('7 + 5 = 13', { delay: 10 });
    await expect.poll(async () => {
      const blocks = await mirroredBlocks(page);
      return (blocks[1] as { data: { latex: string } }).data.latex;
    }).toBe('7 + 5 = 13');

    // Escape closes the editor; the node shows the new KaTeX formula
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Математическое выражение (LaTeX)')).toHaveCount(0);
    await expect(mathNode).toContainText('13');
    expect(await mathNode.locator('.katex').count()).toBeGreaterThan(0);
  });

  test('MATH drag: layout overlay moves, document JSON untouched, position stored right after drag', async ({ page }) => {
    await seed(page, [
      {
        id: TEXT_ID,
        type: 'TEXT',
        version: 1,
        data: { children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Решим пример: ' }] }] },
      },
      { id: MATH_ID, type: 'MATH', version: 1, data: { latex: '7+5=13' } },
    ], { [TEXT_ID]: { x: 100, y: 100 }, [MATH_ID]: { x: 500, y: 300 } });

    const mathNode = page.locator('.react-flow__node[data-id="' + MATH_ID + '"]');
    await expect(mathNode).toBeVisible();
    const before = await mathNode.boundingBox();
    expect(before).not.toBeNull();
    const layoutBefore = await layoutOf(page, MATH_ID);
    const writesBefore = await docWrites(page);
    const mirrorBefore = await mirroredBlocks(page);

    // real mouse drag on the MATH node
    await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2);
    await page.mouse.down();
    await page.mouse.move(before!.x + before!.width / 2 + 180, before!.y + before!.height / 2 + 120, { steps: 12 });
    await page.mouse.up();

    // coordinates changed and persisted in the layout overlay
    const layoutAfter = await layoutOf(page, MATH_ID);
    expect(layoutAfter).not.toBeNull();
    expect(layoutAfter!.x).toBeGreaterThan(layoutBefore!.x + 80);
    expect(layoutAfter!.y).toBeGreaterThan(layoutBefore!.y + 60);
    const flowAfter = await flowPos(page, MATH_ID);
    expect(flowAfter!.x).toBeGreaterThan(layoutBefore!.x + 80);
    expect(flowAfter!.y).toBeGreaterThan(layoutBefore!.y + 60);

    // drag is a layout-only gesture: no document revision, byte-identical mirror
    expect(await docWrites(page)).toBe(writesBefore);
    expect(await mirroredBlocks(page)).toEqual(mirrorBefore);

    // the stored position is the dragged one (not DEFAULT_BLOCK_POSITION)
    expect(layoutAfter).not.toEqual({ x: 160, y: 120 });
  });

  test('reload: TEXT + MATH + edited latex + position survive in the same browser context', async ({ page }) => {
    await seed(page, [
      {
        id: TEXT_ID,
        type: 'TEXT',
        version: 1,
        data: {
          children: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', text: 'Решим пример: ' },
                { type: 'text', text: '. После этого продолжим объяснение.' },
              ],
            },
          ],
        },
      },
      { id: MATH_ID, type: 'MATH', version: 1, data: { latex: '7 + 5 = 13' } },
    ], { [TEXT_ID]: { x: 140, y: 110 }, [MATH_ID]: { x: 620, y: 360 } });

    const textNode = page.locator('[data-canvas-block="text"]');
    const mathNode = page.locator('[data-canvas-block="math"]');
    await expect(textNode).toHaveCount(1);
    await expect(mathNode).toHaveCount(1);
    await expect(textNode).toContainText('Решим пример: ');
    await expect(textNode).toContainText('После этого продолжим объяснение.');
    const mathPosBefore = await flowPos(page, MATH_ID);

    await page.reload();
    await expect(page.getByRole('button', { name: /Добавить/ })).toBeVisible({ timeout: 15000 });

    // TEXT restored with surroundings; MATH restored with the edited latex
    await expect(page.locator('[data-canvas-block="text"]')).toHaveCount(1);
    await expect(page.locator('[data-canvas-block="text"]')).toContainText('Решим пример: ');
    await expect(page.locator('[data-canvas-block="text"]')).toContainText('После этого продолжим объяснение.');
    const mathAfter = page.locator('[data-canvas-block="math"]');
    await expect(mathAfter).toHaveCount(1);
    await expect(mathAfter).toContainText('13');
    await expect(mathAfter).not.toContainText('12');

    // layout restored via the localStorage blockLayout overlay
    expect(await flowPos(page, MATH_ID)).toEqual(mathPosBefore);
    expect(await flowPos(page, TEXT_ID)).toEqual({ x: 140, y: 110 });

    // the restored MATH is selectable and opens its editor with the value
    await mathAfter.click();
    await page.waitForTimeout(600);
    await mathAfter.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)').locator('textarea:not([aria-hidden])');
    await expect(input).toBeVisible();
    await expect(input).toHaveValue('7 + 5 = 13');
  });

  test('layout stays pinned after reload + re-editing (Enter, blur, re-select): no jump to default', async ({ page }) => {
    await seed(page, [
      {
        id: TEXT_ID,
        type: 'TEXT',
        version: 1,
        data: { children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Первый абзац' }] }] },
      },
      { id: MATH_ID, type: 'MATH', version: 1, data: { latex: 'a+b' } },
    ], { [TEXT_ID]: { x: 200, y: 150 }, [MATH_ID]: { x: 640, y: 340 } });

    const textNode = page.locator('[data-canvas-block="text"]');
    const mathNode = page.locator('[data-canvas-block="math"]');
    await expect(textNode).toHaveCount(1);
    await expect(mathNode).toHaveCount(1);

    // 1) TEXT: Enter inside the editor (new paragraph), then Escape.
    await textNode.dblclick();
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Второй абзац', { delay: 10 });
    await page.keyboard.press('Escape');
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    expect(await flowPos(page, TEXT_ID)).toEqual({ x: 200, y: 150 });
    expect(await flowPos(page, MATH_ID)).toEqual({ x: 640, y: 340 });

    // 2) MATH: edit (blur via Escape) — position pinned.
    await mathNode.dblclick();
    const input = page.getByLabel('Математическое выражение (LaTeX)').locator('textarea:not([aria-hidden])');
    await expect(input).toBeVisible();
    await input.click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.type('a-b', { delay: 10 });
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Математическое выражение (LaTeX)')).toHaveCount(0);
    expect(await flowPos(page, MATH_ID)).toEqual({ x: 640, y: 340 });
    expect(await flowPos(page, TEXT_ID)).toEqual({ x: 200, y: 150 });

    // 3) re-select MATH (click) — still pinned; editor opens again.
    await mathNode.click();
    expect(await flowPos(page, MATH_ID)).toEqual({ x: 640, y: 340 });
    await page.waitForTimeout(600);
    await mathNode.dblclick();
    await expect(page.getByLabel('Математическое выражение (LaTeX)')).toBeVisible();
    await page.keyboard.press('Escape');

    // the mirror flushed the text edit and the formula edit (revision-driven)
    const blocks = (await mirroredBlocks(page)) as { type: string; data: { children?: unknown[]; latex?: string } }[];
    expect(JSON.stringify(blocks[0].data)).toContain('Второй абзац');
    expect(blocks[1].data.latex).toBe('a-b');
  });
});
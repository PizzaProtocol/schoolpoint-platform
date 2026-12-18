import { describe, expect, it, vi, type Mock } from 'vitest';
import { useLayoutEffect, useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditableRichBlock } from './EditableRichBlock';
import type { TextFormattingToolbarProps } from './TextFormattingToolbar';
import { htmlToBlockChildren } from '../model/textAstHtml';
import type { BlockChildNode, InlineNode } from '../model/types';

type Run = { type: 'text'; text: string; marks?: unknown[] };

function runsOf(html: string): Run[] {
  const inline = (htmlToBlockChildren(html)[0] as { children: InlineNodeLike[] }).children;
  return inline.map(({ text, marks }) => ({ type: 'text', text: text ?? '', marks }));
}

type InlineNodeLike = { type: string; text?: string; marks?: unknown[]; children?: unknown[] };

const H = 'Hello world';

function paragraph(...children: unknown[]): BlockChildNode {
  return { type: 'paragraph', children: children as InlineNode[] };
}

function sheet(children: unknown[]): BlockChildNode[] {
  return [paragraph(...children)];
}

/** Stateful harness: propagation via onChange mirrors the real lesson store. */
function renderBlock(initial: BlockChildNode[], onCommit: Mock<(next: BlockChildNode[]) => void> = vi.fn()) {
  function Harness() {
    const [value, setValue] = useState(initial);
    return (
      <EditableRichBlock
        value={value}
        onChange={(next) => {
          setValue(next);
          onCommit(next);
        }}
      />
    );
  }
  const utils = render(<Harness />);
  const editor = utils.getByRole('textbox') as HTMLElement;
  return { ...utils, editor, onCommit };
}

function findTextNode(editor: HTMLElement, marker: string): Text {
  const visit = (node: Node): Text | null => {
    if (node.nodeType === Node.TEXT_NODE && (node as Text).data.includes(marker)) return node as Text;
    for (const child of Array.from(node.childNodes)) {
      const found = visit(child);
      if (found) return found;
    }
    return null;
  };
  const node = visit(editor);
  if (!node) throw new Error(`marker "${marker}" not found in ${editor.innerHTML}`);
  return node;
}

function select(editor: HTMLElement, marker: string): void {
  const node = findTextNode(editor, marker);
  const start = node.data.indexOf(marker);
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + marker.length);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function selectAcross(editor: HTMLElement, startMarker: string, endMarker: string): void {
  const startNode = findTextNode(editor, startMarker);
  const endNode = findTextNode(editor, endMarker);
  const range = document.createRange();
  range.setStart(startNode, startNode.data.indexOf(startMarker));
  range.setEnd(endNode, endNode.data.indexOf(endMarker) + endMarker.length);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** jsdom does not fire selectionchange on programmatic ranges — dispatch it. */
function refreshSelection(): void {
  act(() => {
    document.dispatchEvent(new Event('selectionchange'));
  });
}

async function focusEditor(user: ReturnType<typeof userEvent.setup>, editor: HTMLElement): Promise<void> {
  editor.focus();
  await user.click(editor);
}

describe('EditableRichBlock — formatting toolbar integration (Milestone D)', () => {
  it('1. text → color lands in the canonical AST', async () => {
    const user = userEvent.setup();
    const { editor, onCommit } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: [{ type: 'textColor', color: '#FF0000' }] },
    ]);
    expect(onCommit).toHaveBeenCalled();
  });

  it('2. text → fontSize lands in the canonical AST', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: [{ type: 'fontSize', value: 24 }] },
    ]);
  });

  it('3. bold + color combine on the same run', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Жирный' }));
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: ['bold', { type: 'textColor', color: '#FF0000' }] },
    ]);
  });

  it('4. color + fontSize combine into one span and one AST run', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #00A651' }));
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));

    expect(editor.querySelectorAll('span')).toHaveLength(1);
    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      {
        type: 'text',
        text: 'world',
        marks: [
          { type: 'textColor', color: '#00A651' },
          { type: 'fontSize', value: 24 },
        ],
      },
    ]);
  });

  it('5. partial selection color splits exactly the selected run', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'lo wo');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hel' },
      { type: 'text', text: 'lo wo', marks: [{ type: 'textColor', color: '#FF0000' }] },
      { type: 'text', text: 'rld' },
    ]);
  });

  it('6. partial selection fontSize splits exactly the selected run', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'lo wo');
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 32' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hel' },
      { type: 'text', text: 'lo wo', marks: [{ type: 'fontSize', value: 32 }] },
      { type: 'text', text: 'rld' },
    ]);
  });

  it('7. mixed color state shows on the color button', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(
      sheet([
        { type: 'text', text: 'Hello', marks: [{ type: 'textColor', color: '#FF0000' }] },
        { type: 'text', text: ' world' },
      ]),
    );
    await focusEditor(user, editor);
    selectAcross(editor, 'Hello', ' world');
    refreshSelection();

    const colorButton = screen.getByRole('button', { name: 'Цвет текста' });
    expect(colorButton).toHaveAttribute('data-state', 'mixed');
  });

  it('8. mixed fontSize state shows on the size button', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(
      sheet([
        { type: 'text', text: 'Hello', marks: [{ type: 'fontSize', value: 24 }] },
        { type: 'text', text: ' world' },
      ]),
    );
    await focusEditor(user, editor);
    selectAcross(editor, 'Hello', ' world');
    refreshSelection();

    const sizeButton = screen.getByRole('button', { name: 'Размер шрифта' });
    expect(sizeButton).toHaveAttribute('data-state', 'mixed');
    expect(sizeButton).toHaveTextContent('—');
  });

  it('9. clear color preserves fontSize on the cleared segment', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(
      sheet([
        {
          type: 'text',
          text: H,
          marks: [
            { type: 'textColor', color: '#FF0000' },
            { type: 'fontSize', value: 24 },
          ],
        },
      ]),
    );
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Без цвета' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      {
        type: 'text',
        text: 'Hello ',
        marks: [
          { type: 'textColor', color: '#FF0000' },
          { type: 'fontSize', value: 24 },
        ],
      },
      { type: 'text', text: 'world', marks: [{ type: 'fontSize', value: 24 }] },
    ]);
  });

  it('10. clear fontSize preserves color on the cleared segment', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(
      sheet([
        {
          type: 'text',
          text: H,
          marks: [
            { type: 'textColor', color: '#FF0000' },
            { type: 'fontSize', value: 24 },
          ],
        },
      ]),
    );
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Без размера' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      {
        type: 'text',
        text: 'Hello ',
        marks: [
          { type: 'textColor', color: '#FF0000' },
          { type: 'fontSize', value: 24 },
        ],
      },
      { type: 'text', text: 'world', marks: [{ type: 'textColor', color: '#FF0000' }] },
    ]);
  });

  it('11. formatting inside a link preserves the href and the link node', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(
      sheet([
        { type: 'link', url: 'https://example.com', children: [{ type: 'text', text: H }] },
      ]),
    );
    await focusEditor(user, editor);
    select(editor, 'Hello');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #0066FF' }));

    const blocks = htmlToBlockChildren(editor.innerHTML);
    expect(blocks[0]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'link',
          url: 'https://example.com',
          children: [
            { type: 'text', text: 'Hello', marks: [{ type: 'textColor', color: '#0066FF' }] },
            { type: 'text', text: ' world' },
          ],
        },
      ],
    });
  });

  it('12. formatting partial link text does not touch neighboring text', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(
      sheet([
        { type: 'text', text: 'A ' },
        { type: 'link', url: 'https://example.com', children: [{ type: 'text', text: H }] },
        { type: 'text', text: ' !' },
      ]),
    );
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));

    expect(htmlToBlockChildren(editor.innerHTML)).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'A ' },
          {
            type: 'link',
            url: 'https://example.com',
            children: [
              { type: 'text', text: 'Hello ' },
              { type: 'text', text: 'world', marks: [{ type: 'fontSize', value: 24 }] },
            ],
          },
          { type: 'text', text: ' !' },
        ],
      },
    ]);
  });

  it('13. re-applying the same color never creates duplicate spans', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));

    expect(editor.querySelectorAll('span')).toHaveLength(1);
    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: [{ type: 'textColor', color: '#FF0000' }] },
    ]);
  });

  it('14. re-applying the same font size never creates duplicate spans', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));

    expect(editor.querySelectorAll('span')).toHaveLength(1);
    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: [{ type: 'fontSize', value: 24 }] },
    ]);
  });

  it('15. all five legacy marks + color + fontSize round-trip through HTML → AST (≤ MAX_MARKS)', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');

    for (const name of ['Жирный', 'Курсив', 'Подчёркнутый', 'Зачёркнутый', 'Код']) {
      await user.click(screen.getByRole('button', { name }));
    }
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #7B61FF' }));
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 48' }));

    const marks = runsOf(editor.innerHTML).find((run) => run.text === 'world')?.marks;
    expect(marks).toEqual([
      'bold',
      'italic',
      'underline',
      'strikethrough',
      'inlineCode',
      { type: 'textColor', color: '#7B61FF' },
      { type: 'fontSize', value: 48 },
    ]);
    expect(marks?.length).toBeLessThanOrEqual(8);
    expect(screen.getByRole('button', { name: 'Жирный' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('EditableRichBlock — toolbar/editor layout separation (UI fix)', () => {
  /** The toolbar is the direct previous sibling of the contentEditable surface. */
  function toolbarBar(editor: HTMLElement): HTMLElement | null {
    const sibling = editor.previousElementSibling;
    if (sibling?.matches('[data-formatting-toolbar]')) return sibling as HTMLElement;
    return sibling?.querySelector('[data-formatting-toolbar]') ?? null;
  }

  function renderInline(initial: InlineNode[]) {
    function Harness() {
      const [value, setValue] = useState(initial);
      return (
        <EditableRichBlock
          inline
          value={value as unknown as BlockChildNode[]}
          onChange={(next) => setValue(next as unknown as InlineNode[])}
        />
      );
    }
    const utils = render(<Harness />);
    return { ...utils, editor: utils.getByRole('textbox') as HTMLElement };
  }

  it('1. toolbar exists while focused and is removed on blur', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    expect(screen.queryByRole('button', { name: 'Жирный' })).toBeNull();
    await focusEditor(user, editor);
    expect(screen.getByRole('button', { name: 'Жирный' })).toBeInTheDocument();
    fireEvent.blur(editor);
    expect(screen.queryByRole('button', { name: 'Жирный' })).toBeNull();
  });

  it('2. toolbar is a sibling of the contentEditable, never a descendant', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    expect(bar?.parentElement).not.toBe(editor);
    expect(editor.contains(bar)).toBe(false);
    // The critical structural guarantee from the task spec:
    expect(editor.querySelector('[data-formatting-toolbar]')).toBeNull();
  });

  it('3. toolbar DOM never leaks into root.innerHTML', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Жирный' }));

    expect(editor.innerHTML).not.toContain('formatting-toolbar');
    expect(editor.innerHTML).not.toContain('Жирный');
    // The committed HTML still parses to the exact AST — no toolbar markup participates.
    expect(htmlToBlockChildren(editor.innerHTML)).toEqual(sheet([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: ['bold'] },
    ]));
  });

  it('4. placeholder and empty state stay inside the editor surface only', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState<BlockChildNode[]>([]);
      return (
        <EditableRichBlock
          value={value}
          onChange={setValue}
          placeholder="Введите текст…"
        />
      );
    }
    const utils = render(<Harness />);
    const editor = utils.getByRole('textbox') as HTMLElement;
    await focusEditor(user, editor);

    expect(editor).toHaveAttribute('data-empty');
    expect(editor).toHaveAttribute('data-placeholder', 'Введите текст…');
    expect(toolbarBar(editor)).not.toBeNull();
    expect(editor.querySelector('[data-formatting-toolbar]')).toBeNull();
  });

  it('5. click Bold preserves the live selection inside the editor', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Жирный' }));

    const selection = document.getSelection();
    expect(selection?.rangeCount).toBe(1);
    const start = selection?.getRangeAt(0).startContainer;
    expect(editor.contains(start ?? null)).toBe(true);
    expect(runsOf(editor.innerHTML).find((run) => run.text === 'world')?.marks).toEqual(['bold']);
  });

  it('6. click Color preserves the selection through the picker', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));

    // The mark lands on exactly the pre-picker selection — the toolbar
    // mousedown snapshot survived the popover open AND the apply.
    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: [{ type: 'textColor', color: '#FF0000' }] },
    ]);
  });

  it('7. click FontSize preserves the selection through the picker', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    select(editor, 'world');
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));

    expect(runsOf(editor.innerHTML)).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: [{ type: 'fontSize', value: 24 }] },
    ]);
  });

  it('8. link dialog opens outside the contentEditable', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);
    await user.click(screen.getByRole('button', { name: 'Ссылка' }));

    const urlInput = screen.getByLabelText('Адрес ссылки');
    expect(editor.contains(urlInput)).toBe(false);
  });

  it('9. font-size control is compact and never takes excessive width', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const sizeButton = screen.getByRole('button', { name: 'Размер шрифта' });
    expect(sizeButton).toHaveTextContent('Авто');
    expect(sizeButton).toHaveAttribute('data-state', 'none');
    const minWidth = parseInt(getComputedStyle(sizeButton).minWidth || '0', 10);
    expect(minWidth).toBeGreaterThan(0);
    expect(minWidth).toBeLessThanOrEqual(64);
  });

  it('10. color and font-size pickers open from the toolbar (outside the editor)', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    const swatch = screen.getByRole('button', { name: 'Цвет #FF0000' });
    expect(editor.contains(swatch)).toBe(false);
    await user.click(swatch);

    // The picker closes on apply and the toolbar hides with the blur (the
    // editor is no longer focused) — refocus to show it and open the size
    // picker from the toolbar again.
    await focusEditor(user, editor);
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    const preset = screen.getByRole('button', { name: 'Размер 24' });
    expect(editor.contains(preset)).toBe(false);
  });

  it('11. heading (inline) uses the same toolbar layout separation', async () => {
    const user = userEvent.setup();
    const { editor } = renderInline([{ type: 'text', text: 'Заголовок' }]);
    expect(screen.queryByRole('button', { name: 'Жирный' })).toBeNull();
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    expect(bar?.parentElement).not.toBe(editor);
    expect(editor.contains(bar)).toBe(false);
    expect(editor.querySelector('[data-formatting-toolbar]')).toBeNull();
    expect(editor.innerHTML).not.toContain('formatting-toolbar');
  });

  function editorShell(editor: HTMLElement): HTMLElement {
    const shell = editor.closest('[data-editor-shell]');
    if (!shell) throw new Error('editorShell not found');
    return shell as HTMLElement;
  }

  it('12. toolbar is a single horizontal row (flexWrap nowrap, flex direction row)', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    const style = getComputedStyle(bar!);
    expect(style.display).toBe('flex');
    expect(style.flexWrap).toBe('nowrap');
    expect(style.flexDirection).toBe('row');
    expect(style.alignItems).toBe('center');
  });

  it('13. toolbar height stays compact (<= 48px)', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    expect(parseInt(getComputedStyle(bar!).height, 10)).toBeGreaterThan(0);
    expect(parseInt(getComputedStyle(bar!).height, 10)).toBeLessThanOrEqual(48);
  });

  it('14. no toolbar control or spacer uses flex-grow', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    const items = Array.from(bar!.querySelectorAll<HTMLElement>('*'));
    expect(items.length).toBeGreaterThan(0);
    for (const el of items) {
      expect(getComputedStyle(el).flexGrow, el.outerHTML).toBe('0');
    }
  });

  it('15. font-size control stays compact (height 32, width <= 80px)', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const sizeButton = screen.getByRole('button', { name: 'Размер шрифта' });
    const style = getComputedStyle(sizeButton);
    expect(parseInt(style.height, 10)).toBeLessThanOrEqual(40);
    const maxWidth = parseInt(style.maxWidth, 10);
    expect(maxWidth).toBeGreaterThan(0);
    expect(maxWidth).toBeLessThanOrEqual(80);
  });

  it('16. color button stays compact (32x32, <= 36px square)', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const colorButton = screen.getByRole('button', { name: 'Цвет текста' });
    const style = getComputedStyle(colorButton);
    expect(parseInt(style.height, 10)).toBeLessThanOrEqual(36);
    expect(parseInt(style.width, 10)).toBeLessThanOrEqual(36);
    expect(parseInt(style.width, 10)).toBeGreaterThan(0);
  });

  it('17. link button lives inside the toolbar row', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    expect(bar!.contains(screen.getByRole('button', { name: 'Ссылка' }))).toBe(true);
  });

  it('18. toolbar and editor are direct children of the same editorShell — no intermediate frame container', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    const shell = editorShell(editor);
    await focusEditor(user, editor);

    const bar = toolbarBar(editor);
    expect(bar).not.toBeNull();
    expect(shell.contains(editor)).toBe(true);
    expect(shell.contains(bar)).toBe(true);
    // The shell's children are exactly [toolbar, contentEditable]: nothing
    // between the shell and the two surfaces can draw a border/focus ring.
    expect(bar!.parentElement).toBe(shell);
    expect(editor.parentElement).toBe(shell);
    expect(shell.children).toHaveLength(2);
  });

  it('19. only the editorShell carries the border — no second card', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    await focusEditor(user, editor);

    const shell = editorShell(editor);
    const shellStyle = getComputedStyle(shell);
    expect(shellStyle.borderWidth).toBe('1px');
    expect(shellStyle.borderStyle).toBe('solid');
    expect(parseInt(shellStyle.borderRadius, 10)).toBeGreaterThan(0);

    // The toolbar has no full box border — only the divider line below it.
    const bar = toolbarBar(editor)!;
    const barStyle = getComputedStyle(bar);
    expect(barStyle.borderTopStyle).toBe('none');
    expect(barStyle.borderLeftStyle).toBe('none');
    expect(barStyle.borderRightStyle).toBe('none');
    expect(barStyle.borderBottomStyle).toBe('solid');
    expect(barStyle.borderBottomWidth).toBe('1px');

    // The editing surface itself has no border — the focus frame never wraps
    // the editor alone, so no second green card can appear.
    const editorStyle = getComputedStyle(editor);
    expect(editorStyle.borderStyle).toBe('none');
  });

  it('20. the focus border wraps the whole shell and changes color on focus', async () => {
    const user = userEvent.setup();
    const { editor } = renderBlock(sheet([{ type: 'text', text: H }]));
    const shell = editorShell(editor);
    const blurred = getComputedStyle(shell).borderColor;
    await focusEditor(user, editor);
    const focused = getComputedStyle(shell).borderColor;

    expect(blurred).not.toBe('');
    expect(focused).not.toBe('');
    expect(focused).not.toBe(blurred);
  });
});

describe('EditableRichBlock — paragraph structure survives blur (canvas layout stability)', () => {
  it('1. blank lines created with Enter (trailing empty paragraphs) survive blur untouched', () => {
    const { editor, onCommit } = renderBlock(sheet([{ type: 'text', text: 'Первая' }]));
    editor.focus();
    // Browser Enter behavior: the last paragraph is split and two blank
    // paragraphs follow the text (the user pressed Enter twice).
    editor.innerHTML = '<p>Первая</p><p><br></p><p><br></p>';
    fireEvent.input(editor);

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect((onCommit.mock.calls[0][0] as BlockChildNode[]).map((child) => child.type)).toEqual([
      'paragraph',
      'paragraph',
      'paragraph',
    ]);

    fireEvent.blur(editor);
    // The blur must not trim or collapse the typed structure away.
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(htmlToBlockChildren(editor.innerHTML)).toEqual([
      paragraph({ type: 'text', text: 'Первая' }),
      paragraph(),
      paragraph(),
    ]);
  });

  it('2. blurring an untouched empty editor commits nothing (no spurious revision)', () => {
    const { editor, onCommit } = renderBlock([]);
    expect(editor.innerHTML).toBe('<p><br></p>');

    fireEvent.blur(editor);

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('3. the editing surface paints blank paragraphs with <br> (same footprint as idle)', () => {
    const { editor } = renderBlock([paragraph({ type: 'text', text: 'Первая' }), paragraph()]);
    expect(editor.innerHTML).toBe('<p>Первая</p><p><br></p>');
  });

  it('4. typing into a blank line merges content; blur keeps the structure', () => {
    const { editor, onCommit } = renderBlock([paragraph({ type: 'text', text: 'Первая' }), paragraph()]);
    editor.focus();
    editor.innerHTML = '<p>Первая</p><p>вторая</p>';
    fireEvent.input(editor);
    fireEvent.blur(editor);

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect((onCommit.mock.calls[0][0] as BlockChildNode[]).map((child) => (child.type === 'paragraph' ? child.children : []))).toEqual([
      [{ type: 'text', text: 'Первая' }],
      [{ type: 'text', text: 'вторая' }],
    ]);
  });
});

describe('EditableRichBlock — inline icon insertion (icon only, no label text)', () => {
  it('1. picking an icon inserts ONLY the image — the Russian label never reaches the DOM or the AST', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn<(next: BlockChildNode[]) => void>();
    const { editor } = renderBlock(sheet([{ type: 'text', text: 'Before' }]), onCommit);
    await focusEditor(user, editor);
    // Collapsed caret at the end of the paragraph text.
    const caret = document.createRange();
    const textNode = findTextNode(editor, 'Before');
    caret.setStart(textNode, textNode.data.length);
    caret.collapse(true);
    const sel = document.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(caret);

    await user.click(screen.getByRole('button', { name: 'Иконка' }));
    await user.click(screen.getByRole('menuitem', { name: 'Лампочка' }));

    // Surface: exactly one icon image, no label text anywhere — only the
    // original text plus the caret space after the icon.
    expect(editor.querySelectorAll('span.inline-icon img')).toHaveLength(1);
    expect(editor.textContent?.replace(/\u00a0/g, ' ')).toBe('Before ');

    // Committed AST: childless inline-icon node, no label text node.
    expect(onCommit).toHaveBeenCalled();
    const next = onCommit.mock.calls[onCommit.mock.calls.length - 1][0] as BlockChildNode[];
    const first = next[0];
    expect(first.type).toBe('paragraph');
    const nodes: InlineNode[] = first.type === 'paragraph' ? first.children : [];
    expect(nodes.map((n) => n.type)).toEqual(['text', 'inline-icon', 'text']);
    expect(nodes[0]).toEqual({ type: 'text', text: 'Before' });
    expect(nodes[1]).toEqual({ type: 'inline-icon', id: expect.any(String), iconId: 'lightbulb' });
    expect(nodes[1]).not.toHaveProperty('children');
    expect(nodes[2]).toEqual({ type: 'text', text: ' ' });
  });
});

describe('EditableRichBlock — paste/blur value preservation', () => {
  it('paste ignores a stale selection outside the editor and commits the text', () => {
    const onCommit = vi.fn<(next: BlockChildNode[]) => void>();
    const { editor } = renderBlock([], onCommit);

    const outside = document.createElement('div');
    outside.textContent = 'outside text';
    document.body.appendChild(outside);
    const staleRange = document.createRange();
    staleRange.selectNodeContents(outside);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(staleRange);

    fireEvent.paste(editor, {
      clipboardData: { getData: () => 'My name is Anna...' },
    });

    expect(editor.textContent).toContain('My name is Anna...');
    expect(outside.textContent).toBe('outside text');
    const last = onCommit.mock.calls[onCommit.mock.calls.length - 1]?.[0];
    expect(JSON.stringify(last)).toContain('My name is Anna...');

    outside.remove();
    selection?.removeAllRanges();
  });

  it('blur never overwrites a non-empty value with an empty DOM snapshot', () => {
    const onCommit = vi.fn<(next: BlockChildNode[]) => void>();
    const { editor } = renderBlock(sheet([{ type: 'text', text: 'My name is Anna...' }]), onCommit);

    // Simulate a stale/empty editing surface (selection/paint race).
    editor.innerHTML = '<p><br></p>';
    fireEvent.blur(editor);

    expect(onCommit).not.toHaveBeenCalled();
    expect(editor.textContent).toContain('My name is Anna...');
  });

  it('autoFocus uses preventScroll and installs the selection inside the editor', () => {
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      const { getByRole } = render(
        <EditableRichBlock value={[]} onChange={vi.fn()} autoFocus placeholder="Введите текст…" />,
      );
      const editor = getByRole('textbox');
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      const selection = document.getSelection();
      expect(selection?.rangeCount ?? 0).toBeGreaterThan(0);
      expect(editor.contains(selection!.anchorNode)).toBe(true);
    } finally {
      focusSpy.mockRestore();
    }
  });
});

describe('EditableRichBlock — customToolbar (heading color-only toolbar)', () => {
  function ColorOnlyToolbar({ onSetTextColor }: Pick<TextFormattingToolbarProps, 'onSetTextColor'>) {
    return (
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onSetTextColor('#FF0000')}>
        Только цвет
      </button>
    );
  }

  it('replaces the default toolbar and applies color to the whole inline block without selection', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn<(next: BlockChildNode[]) => void>();
    const { getByRole, queryByRole } = render(
      <EditableRichBlock
        inline
        customToolbar={ColorOnlyToolbar as React.ComponentType<TextFormattingToolbarProps>}
        value={[{ type: 'text', text: 'Заголовок' }]}
        onChange={onCommit}
      />,
    );
    const editor = getByRole('textbox');
    await focusEditor(user, editor);

    expect(queryByRole('button', { name: 'Жирный' })).toBeNull();
    await user.click(getByRole('button', { name: 'Только цвет' }));

    const last = onCommit.mock.calls[onCommit.mock.calls.length - 1]?.[0];
    expect(last).toEqual([
      { type: 'text', text: 'Заголовок', marks: [{ type: 'textColor', color: '#FF0000' }] },
    ]);
  });
});

describe('EditableRichBlock — inline paint when focus lands before useEffect', () => {
  it('renders the existing heading text even if the surface is already focused on mount', () => {
    function FocusBeforePaint() {
      const hostRef = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        // Runs before EditableRichBlock's passive paint effect — the exact
        // focus-before-paint race that used to leave the heading empty.
        hostRef.current
          ?.querySelector<HTMLElement>('[contenteditable="true"]')
          ?.focus();
      }, []);
      return (
        <div ref={hostRef}>
          <EditableRichBlock
            inline
            value={[{ type: 'text', text: 'Заголовок' }]}
            onChange={vi.fn()}
          />
        </div>
      );
    }

    render(<FocusBeforePaint />);
    const editor = screen.getByRole('textbox');
    expect(document.activeElement).toBe(editor);
    expect(editor.textContent).toBe('Заголовок');
  });
});

import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LessonBlock } from './LessonBlock';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore } from '../model/editorStore';
import { createTextBlock, createDividerBlock } from '../model/adapters';
import type { EditorDocument, LessonBlock as LessonBlockModel } from '../model/types';

const CONTEXT_VALUE: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 1,
  lessonTitle: 'Test lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function docWith(blocks: LessonBlockModel[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

function renderBlock(blockId: string, overrides: Partial<LessonEditorContextValue> = {}): HTMLElement {
  const view = render(
    <LessonEditorContext.Provider value={{ ...CONTEXT_VALUE, ...overrides }}>
      <LessonBlock blockId={blockId} />
    </LessonEditorContext.Provider>,
  );
  return view.container;
}

function blockRoot(container: HTMLElement, type: string): Element {
  const root = container.querySelector(`[data-block-type="${type}"]`);
  if (root == null) {
    throw new Error(`Block root [data-block-type="${type}"] not found`);
  }
  return root;
}

function blockIds(): string[] {
  return useEditorStore.getState().document.blocks.map((block) => block.id);
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('LessonBlock — registry dispatch', () => {
  it('renders the registered editor for the block type', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    const container = renderBlock(a.id);

    expect(container.querySelector('[contenteditable="true"]')).not.toBeNull();
  });

  it('shows a readable fallback when the block type has no registered editor', () => {
    const divider = createDividerBlock();
    useEditorStore.getState().setDocument(docWith([divider]));
    renderBlock(divider.id);

    expect(screen.getByText(/Блок DIVIDER — редактирование недоступно/)).toBeInTheDocument();
  });
});

describe('LessonBlock — selection', () => {
  it('selects the block when clicked', async () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    const user = userEvent.setup();
    const container = renderBlock(a.id);

    await user.click(blockRoot(container, 'TEXT'));

    expect(useEditorStore.getState().selectedBlockId).toBe(a.id);
  });
});

describe('LessonBlock — keyboard reorder controls', () => {
  it('moves the block up via "Переместить выше" (position-only, array order kept)', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    // Position a above b so b can move up under a.
    a.position = { x: 0, y: 0 };
    b.position = { x: 0, y: 200 };
    useEditorStore.getState().setDocument(docWith([a, b]));
    const user = userEvent.setup();
    renderBlock(b.id);

    await user.click(screen.getByRole('button', { name: 'Переместить выше' }));

    // Array order unchanged — b stays after a.
    expect(blockIds()).toEqual([a.id, b.id]);
    // b docked under a: a.y(0) + a.height + STACK_GAP.
    const state = useEditorStore.getState();
    const bBlock = state.document.blocks.find((block) => block.id === b.id)!;
    expect(bBlock.position.y).toBeGreaterThan(0);
    expect(bBlock.position.y).toBeLessThan(200);
  });

  it('moves the block down via "Переместить ниже" (position-only, array order kept)', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    // Position a above b so a can move down toward b.
    a.position = { x: 0, y: 0 };
    b.position = { x: 0, y: 400 };
    useEditorStore.getState().setDocument(docWith([a, b]));
    const user = userEvent.setup();
    renderBlock(a.id);

    await user.click(screen.getByRole('button', { name: 'Переместить ниже' }));

    // Array order unchanged — a stays before b.
    expect(blockIds()).toEqual([a.id, b.id]);
    // a docked above b: b.y(400) - a.height - STACK_GAP.
    const state = useEditorStore.getState();
    const aBlock = state.document.blocks.find((block) => block.id === a.id)!;
    expect(aBlock.position.y).toBeGreaterThan(0);
    expect(aBlock.position.y).toBeLessThan(400);
  });

  it('disables move-up for the first block', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    renderBlock(a.id);

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeDisabled();
  });

  it('disables move-down for the last block', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    renderBlock(b.id);

    expect(screen.getByRole('button', { name: 'Переместить ниже' })).toBeDisabled();
  });
});

describe('LessonBlock — duplicate/delete delegation', () => {
  it('duplicates the block via "Дублировать блок"', async () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    const user = userEvent.setup();
    renderBlock(a.id);

    await user.click(screen.getByRole('button', { name: 'Дублировать блок' }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks[0].id).toBe(a.id);
    expect(blocks[0].id).not.toBe(blocks[1].id);
    expect(useEditorStore.getState().selectedBlockId).toBe(blocks[1].id);
  });

  it('deletes the block via "Удалить блок"', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    const user = userEvent.setup();
    renderBlock(a.id);

    await user.click(screen.getByRole('button', { name: 'Удалить блок' }));

    expect(blockIds()).toEqual([b.id]);
  });
});

describe('LessonBlock — overflow menu', () => {
  it('opens the menu and duplicate via menu closes it', async () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    const user = userEvent.setup();
    renderBlock(a.id);

    await user.click(screen.getByRole('button', { name: 'Ещё действия' }));
    expect(screen.getByRole('menuitem', { name: 'Дублировать' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Удалить блок' })).toBeInTheDocument();

    await user.click(screen.getByRole('menuitem', { name: 'Дублировать' }));

    expect(screen.queryByRole('menuitem', { name: 'Дублировать' })).not.toBeInTheDocument();
    expect(useEditorStore.getState().document.blocks).toHaveLength(2);
  });

  it('deletes via the menu and closes it', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    const user = userEvent.setup();
    renderBlock(a.id);

    await user.click(screen.getByRole('button', { name: 'Ещё действия' }));
    await user.click(screen.getByRole('menuitem', { name: 'Удалить блок' }));

    expect(screen.queryByRole('menuitem', { name: 'Удалить блок' })).not.toBeInTheDocument();
    expect(blockIds()).toEqual([b.id]);
  });
});

describe('LessonBlock — read-only', () => {
  it('hides mutation controls when the context is read-only', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    renderBlock(a.id, { readOnly: true });

    expect(screen.queryByRole('button', { name: 'Переместить выше' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Перетащить блок' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Дублировать блок' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Удалить блок' })).not.toBeInTheDocument();
  });

  it('hides mutation controls and the drag handle when the store is read-only', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    useEditorStore.getState().setReadOnly(true);
    renderBlock(a.id);

    expect(screen.queryByRole('button', { name: 'Переместить выше' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Переместить ниже' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Перетащить блок' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ещё действия' })).not.toBeInTheDocument();
  });

  it('passes readOnly=true to the registered editor', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    useEditorStore.getState().setReadOnly(true);
    const container = renderBlock(a.id);

    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });
});

describe('LessonBlock — accessible names', () => {
  it('exposes stable accessible names for every control', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    const c = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b, c]));
    renderBlock(b.id);

    const names = [
      'Переместить выше',
      'Переместить ниже',
      'Перетащить блок',
      'Дублировать блок',
      'Удалить блок',
      'Ещё действия',
    ];
    for (const name of names) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });
});
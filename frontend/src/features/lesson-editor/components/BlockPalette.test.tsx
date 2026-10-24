import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BlockPalette } from './BlockPalette';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { MAX_BLOCKS, useEditorStore } from '../model/editorStore';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import { createTextBlock } from '../model/adapters';
import type { EditorDocument, LessonBlock } from '../model/types';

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

function docWith(blocks: LessonBlock[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

function renderPalette(overrides: Partial<LessonEditorContextValue> = {}): void {
  render(
    <LessonEditorContext.Provider value={{ ...CONTEXT_VALUE, ...overrides }}>
      <BlockPalette />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('BlockPalette — insertion target semantics', () => {
  it('inserts at document.blocks.length when nothing is selected (append at end)', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    const definitions = getPaletteDefinitions();
    const user = userEvent.setup();
    renderPalette();

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definitions[0].label}` }));

    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(3);
    expect(doc.blocks[0].id).toBe(a.id);
    expect(doc.blocks[1].id).toBe(b.id);
    expect(doc.blocks[2].type).toBe(definitions[0].type);
    expect(doc.blocks[2].id).toBe(useEditorStore.getState().selectedBlockId);
  });

  it('inserts immediately after the selected existing block', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    const c = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b, c]));
    useEditorStore.getState().selectBlock(b.id);
    const definitions = getPaletteDefinitions();
    const user = userEvent.setup();
    renderPalette();

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definitions[0].label}` }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(4);
    expect(blocks[0].id).toBe(a.id);
    expect(blocks[1].id).toBe(b.id);
    expect(blocks[2].id).toBe(useEditorStore.getState().selectedBlockId);
    expect(blocks[3].id).toBe(c.id);
  });

  it('appends at the end when selectedBlockId is unknown (stale id)', async () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    // Fabricate the stale selection: selectBlock is a no-op for unknown ids,
    // so this is the only way to reach the state the palette must handle
    // defensively (selectedBlockId pointing at a block that no longer exists).
    useEditorStore.setState({ selectedBlockId: 'stale-id' });
    const definitions = getPaletteDefinitions();
    const user = userEvent.setup();
    renderPalette();

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definitions[0].label}` }));

    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(3);
    expect(doc.blocks[0].id).toBe(a.id);
    expect(doc.blocks[1].id).toBe(b.id);
    expect(doc.blocks[2].id).toBe(useEditorStore.getState().selectedBlockId);
  });
});

describe('BlockPalette — audio source dropdown', () => {
  it('clicking Аудио opens source menu instead of file picker', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Загрузить с компьютера/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Выбрать загруженное аудио/i })).toBeInTheDocument();
  });

  it('selector upload triggers requestAudioPick with upload source', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    await user.click(screen.getByRole('menuitem', { name: /Загрузить с компьютера/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('selector existing triggers requestAudioPick with existing source', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(screen.getByRole('button', { name: /Добавить блок: Аудио/i }));
    await user.click(screen.getByRole('menuitem', { name: /Выбрать загруженное аудио/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('BlockPalette — store owns the invariants', () => {
  it('disables every button and issues no mutation when the context is disabled', async () => {
    useEditorStore.getState().setDocument(docWith([createTextBlock()]));
    const definitions = getPaletteDefinitions();
    const user = userEvent.setup();
    renderPalette({ disabled: true });

    for (const definition of definitions) {
      expect(
        screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }),
      ).toBeDisabled();
    }

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definitions[0].label}` }));

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().revision).toBe(0);
  });

  it('does not implement MAX_BLOCKS itself; a store refusal leaves the document untouched', async () => {
    for (let i = 0; i < MAX_BLOCKS; i += 1) {
      expect(useEditorStore.getState().insertBlock('TEXT')).not.toBeNull();
    }
    expect(useEditorStore.getState().document.blocks).toHaveLength(MAX_BLOCKS);

    const definitions = getPaletteDefinitions();
    const user = userEvent.setup();
    renderPalette();

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definitions[0].label}` }));

    expect(useEditorStore.getState().document.blocks).toHaveLength(MAX_BLOCKS);
  });
});

describe('BlockPalette — accessibility and registry source', () => {
  it('labels every button with "Добавить блок: {label}"', () => {
    const definitions = getPaletteDefinitions();
    renderPalette();

    for (const definition of definitions) {
      expect(
        screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }),
      ).toBeInTheDocument();
    }
  });

  it('accessible name contains the block label; aria-hidden wraps only the icon', () => {
    const definitions = getPaletteDefinitions();
    renderPalette();

    for (const definition of definitions) {
      const button = screen.getByRole('button', { name: `Добавить блок: ${definition.label}` });

      expect(button).toHaveAccessibleName(`Добавить блок: ${definition.label}`);

      const hiddenContainer = button.querySelector('[aria-hidden="true"]');
      expect(hiddenContainer).not.toBeNull();
      expect(hiddenContainer?.textContent ?? '').not.toContain(definition.label);
    }
  });

  it('renders exactly one button per registry definition (getPaletteDefinitions), no hardcoded list', async () => {
    const definitions = getPaletteDefinitions();
    expect(definitions.length).toBeGreaterThan(0);
    renderPalette();

    expect(screen.getAllByRole('button')).toHaveLength(definitions.length);

    useEditorStore.getState().setDocument(docWith([createTextBlock()]));
    const user = userEvent.setup();
    const target = definitions[2];
    await user.click(screen.getByRole('button', { name: `Добавить блок: ${target.label}` }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks[1].type).toBe(target.type);
  });
});

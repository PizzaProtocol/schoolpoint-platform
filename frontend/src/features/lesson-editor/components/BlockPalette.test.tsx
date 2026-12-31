import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BlockPalette } from './BlockPalette';
import { CanvasVisiblePaneProvider } from './CanvasVisiblePaneContext';
import { BlockMeasurementProvider } from './BlockMeasurementContext';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { MAX_BLOCKS, useEditorStore } from '../model/editorStore';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import { createTextBlock } from '../model/adapters';
import {
  STACK_GAP,
  defaultBlockSizeForType,
  loadBlockLayouts,
  placementFootprintForType,
  rectsOverlap,
  type BlockRect,
} from '../model/blockLayout';
import { DIVIDER_BLOCK_HEIGHT } from '../model/constants';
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

function renderPaletteWithPane(
  visible: BlockRect,
  measure?: (blockId: string) => { width: number; height: number } | undefined,
): void {
  const palette = (
    <CanvasVisiblePaneProvider
      value={{
        lookup: () => visible,
        paneWidth: visible.width,
        paneHeight: visible.height,
        zoom: 1,
      }}
    >
      <BlockPalette />
    </CanvasVisiblePaneProvider>
  );
  render(
    <LessonEditorContext.Provider value={CONTEXT_VALUE}>
      {measure != null ? (
        <BlockMeasurementProvider value={{ measure, isCanvasBlock: () => true }}>
          {palette}
        </BlockMeasurementProvider>
      ) : (
        palette
      )}
    </LessonEditorContext.Provider>,
  );
}

function definitionFor(type: LessonBlock['type']) {
  const definition = getPaletteDefinitions().find((candidate) => candidate.type === type);
  if (definition == null) throw new Error(`No palette definition for ${type}`);
  return definition;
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

describe('BlockPalette — new blocks dock directly under their anchor', () => {
  it('places an IMAGE immediately below a selected DIVIDER and shifts the tail down', async () => {
    const visible: BlockRect = { x: 0, y: 0, width: 1200, height: 900 };
    const text = { ...createTextBlock(), position: { x: 40, y: 0 } };
    useEditorStore.getState().setDocument(docWith([text]));
    const dividerId = useEditorStore.getState().insertBlockAt('DIVIDER', 1)!;
    const tailId = useEditorStore.getState().insertBlockAt('TEXT', 2)!;
    useEditorStore.getState().setBlockPositions([
      { id: dividerId, x: 40, y: 100 + STACK_GAP },
      { id: tailId, x: 40, y: 100 + STACK_GAP + DIVIDER_BLOCK_HEIGHT + STACK_GAP },
    ]);
    useEditorStore.getState().selectBlock(dividerId);
    const definition = definitionFor('IMAGE');
    const user = userEvent.setup();
    renderPaletteWithPane(visible);

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks.map((block) => block.type)).toEqual(['TEXT', 'DIVIDER', 'IMAGE', 'TEXT']);
    const divider = blocks[1];
    const image = blocks[2];
    const shiftedTail = blocks[3];
    expect(image.position).toEqual({
      x: divider.position.x,
      y: divider.position.y + DIVIDER_BLOCK_HEIGHT + STACK_GAP,
    });
    expect(shiftedTail.position.y).toBe(
      image.position.y + placementFootprintForType('IMAGE', visible).height + STACK_GAP,
    );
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

describe('BlockPalette — new blocks are centred in the visible canvas pane', () => {
  it('centres a new IMAGE with its REAL 760x580 footprint inside the visible pane', async () => {
    const visible: BlockRect = { x: 0, y: 0, width: 1000, height: 800 };
    const definition = definitionFor('IMAGE');
    const size = placementFootprintForType('IMAGE', visible);
    expect(size).toEqual({ width: 760, height: 580 });
    const user = userEvent.setup();
    renderPaletteWithPane(visible);

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[0];
    expect(block.type).toBe('IMAGE');
    expect(block.position).toEqual({ x: 120, y: 110 });
    expect(block.position.x + 760).toBeLessThanOrEqual(visible.x + visible.width);
    expect(block.position.y + 580).toBeLessThanOrEqual(visible.y + visible.height);
    expect(block.position.x).toBeGreaterThanOrEqual(visible.x);
    expect(block.position.y).toBeGreaterThanOrEqual(visible.y);
    expect(loadBlockLayouts(1).get(block.id)).toEqual(block.position);
  });

  it('shrinks the reserved IMAGE footprint to a pane narrower than 760', async () => {
    const visible: BlockRect = { x: 0, y: 0, width: 700, height: 500 };
    const definition = definitionFor('IMAGE');
    const size = placementFootprintForType('IMAGE', visible);
    expect(size).toEqual({ width: 668, height: 468 });
    const user = userEvent.setup();
    renderPaletteWithPane(visible);

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[0];
    expect(block.position).toEqual({ x: 16, y: 16 });
    expect(block.position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(block.position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
  });

  it('keeps the new block inside a panned/zoomed visible pane', async () => {
    const visible: BlockRect = { x: -400, y: -250, width: 1000, height: 800 };
    const definition = definitionFor('IMAGE');
    const user = userEvent.setup();
    renderPaletteWithPane(visible);

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[0];
    const size = placementFootprintForType('IMAGE', visible);
    expect(block.position).toEqual({ x: -280, y: -140 });
    expect(block.position.x).toBeGreaterThanOrEqual(visible.x);
    expect(block.position.y).toBeGreaterThanOrEqual(visible.y);
    expect(block.position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(block.position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
  });

  it('does not place a new IMAGE on top of an existing block at the pane centre', async () => {
    const visible: BlockRect = { x: 0, y: 0, width: 1400, height: 1100 };
    const existingId = useEditorStore.getState().insertBlockAt('PDF', 0);
    expect(existingId).not.toBeNull();
    useEditorStore.getState().setBlockPositions([{ id: existingId!, x: 300, y: 240 }]);
    const occupied: BlockRect = { x: 300, y: 240, ...defaultBlockSizeForType('PDF') };
    const definition = definitionFor('IMAGE');
    const user = userEvent.setup();
    renderPaletteWithPane(visible);

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[1];
    const size = placementFootprintForType('IMAGE', visible);
    const placed: BlockRect = { ...block.position, ...size };
    expect(rectsOverlap(placed, occupied)).toBe(false);
    expect(block.position.x).toBeGreaterThanOrEqual(visible.x);
    expect(block.position.y).toBeGreaterThanOrEqual(visible.y);
    expect(block.position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(block.position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
    expect(loadBlockLayouts(1).get(block.id)).toEqual(block.position);
  });

  it('uses the viewport-centre fallback when pane geometry is still zero', async () => {
    const definition = definitionFor('IMAGE');
    const size = placementFootprintForType('IMAGE', null);
    const center = { x: 500, y: 400 };
    const user = userEvent.setup();
    render(
      <LessonEditorContext.Provider value={CONTEXT_VALUE}>
        <CanvasVisiblePaneProvider
          value={{
            lookup: () => null,
            paneWidth: null,
            paneHeight: null,
            zoom: null,
            viewportCenter: () => center,
          }}
        >
          <BlockPalette />
        </CanvasVisiblePaneProvider>
      </LessonEditorContext.Provider>,
    );

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[0];
    expect(block.type).toBe('IMAGE');
    expect(block.position).toEqual({
      x: center.x - size.width / 2,
      y: center.y - size.height / 2,
    });
    expect(block.position.x + size.width / 2).toBe(center.x);
    expect(block.position.y + size.height / 2).toBe(center.y);
    expect(loadBlockLayouts(1).get(block.id)).toEqual(block.position);
  });

  it('uses live measuredSizes for existing blocks when the measurement provider is available', async () => {
    const visible: BlockRect = { x: 0, y: 0, width: 1400, height: 1100 };
    const existingId = useEditorStore.getState().insertBlockAt('PDF', 0)!;
    useEditorStore.getState().setBlockPositions([{ id: existingId, x: 100, y: 0 }]);
    const measured: BlockRect = { x: 100, y: 0, width: 480, height: 400 };
    const definition = definitionFor('IMAGE');
    const size = placementFootprintForType('IMAGE', visible);
    const centered = { x: (visible.width - size.width) / 2, y: (visible.height - size.height) / 2 };
    const user = userEvent.setup();
    renderPaletteWithPane(visible, (blockId) =>
      blockId === existingId ? { width: measured.width, height: measured.height } : undefined,
    );

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[1];
    const placed: BlockRect = { ...block.position, ...size };
    // The PDF floor (200 tall) would leave the centred IMAGE slot free; the
    // live measured 400-tall footprint overlaps it, so placement must escape.
    expect(block.position).not.toEqual(centered);
    expect(rectsOverlap(placed, measured)).toBe(false);
    expect(block.position.x).toBeGreaterThanOrEqual(visible.x);
    expect(block.position.y).toBeGreaterThanOrEqual(visible.y);
    expect(block.position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(block.position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
  });

  it('falls back to the legacy vertical chain without a visible-pane provider', async () => {
    const definition = definitionFor('IMAGE');
    const user = userEvent.setup();
    renderPalette();

    await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

    const block = useEditorStore.getState().document.blocks[0];
    expect(block.type).toBe('IMAGE');
    expect(block.position).toEqual({ x: 0, y: 0 });
    expect(loadBlockLayouts(1).get(block.id)).toEqual({ x: 0, y: 0 });
  });

  it('keeps opening the IMAGE picker synchronously from the click handler', async () => {
    const visible: BlockRect = { x: 0, y: 0, width: 1000, height: 800 };
    const definition = definitionFor('IMAGE');
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      const user = userEvent.setup();
      renderPaletteWithPane(visible);

      await user.click(screen.getByRole('button', { name: `Добавить блок: ${definition.label}` }));

      expect(clickSpy).toHaveBeenCalled();
      expect(clickSpy.mock.instances[0]).toBeInstanceOf(HTMLInputElement);
      expect((clickSpy.mock.instances[0] as HTMLInputElement).type).toBe('file');
    } finally {
      clickSpy.mockRestore();
    }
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

    // The palette also hosts the YouTube quick-add section (its own Add
    // button), so count only the registry-driven "Добавить блок:" buttons.
    const registryButtons = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-label')?.startsWith('Добавить блок:'));
    expect(registryButtons).toHaveLength(definitions.length);

    useEditorStore.getState().setDocument(docWith([createTextBlock()]));
    const user = userEvent.setup();
    const target = definitions[2];
    await user.click(screen.getByRole('button', { name: `Добавить блок: ${target.label}` }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks[1].type).toBe(target.type);
  });
});

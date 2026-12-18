import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { TextFormattingToolbar } from './TextFormattingToolbar';
import { TextNode } from './TextNode';
import { LessonDocumentRenderer } from './LessonDocumentRenderer';
import type { SelectionMarkState } from '../model/textSelection';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { useEditorStore } from '../model/editorStore';
import { useRetellModeStore } from '../model/retellModeStore';
import { createTextBlock } from '../model/adapters';
import type { LessonBlock, TextBlock } from '../model/types';

const authState = vi.hoisted(() => ({
  user: { roles: ['TEACHER'] as string[] } as { roles: string[] } | null,
}));

vi.mock('@/app/providers/AuthProvider', () => ({
  useOptionalAuthState: () => authState,
}));

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, NodeResizeControl: () => null };
});

const NO_MARKS: SelectionMarkState = {
  bold: 'inactive',
  italic: 'inactive',
  underline: 'inactive',
  strikethrough: 'inactive',
  inlineCode: 'inactive',
  textColor: undefined,
  fontSize: undefined,
};

function makeText(text: string, overrides: Partial<TextBlock['data']> = {}): TextBlock {
  const block = createTextBlock([{ type: 'paragraph', children: [{ type: 'text', text }] }]);
  block.data = { ...block.data, ...overrides };
  return block;
}

function renderToolbar(blockId: string) {
  const callbacks = {
    onToggleLegacyMark: vi.fn(),
    onSetTextColor: vi.fn(),
    onClearTextColor: vi.fn(),
    onSetFontSize: vi.fn(),
    onClearFontSize: vi.fn(),
    onLinkClick: vi.fn(),
    onPickerOpenChange: vi.fn(),
  };
  return render(<TextFormattingToolbar marks={NO_MARKS} {...callbacks} blockId={blockId} />);
}

function renderTextNode(blockId: string) {
  return render(
    <ReactFlowProvider>
      <TextNode
        id={blockId}
        data={{ kind: 'text', blockId } as CanvasNodeData}
        selected={false}
        selectable
        deletable
        draggable
        isConnectable={false}
        type="text"
        zIndex={1}
        positionAbsoluteX={0}
        positionAbsoluteY={0}
        dragging={false}
        width={600}
        height={120}
      />
    </ReactFlowProvider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
  useRetellModeStore.getState().reset();
  authState.user = { roles: ['TEACHER'] };
});

describe('retell mode — toolbar toggle', () => {
  it('turns retell on, immediately hides the toolbar block and configured blocks, and toggles off', () => {
    const target = makeText('Текст урока');
    const configured = makeText('Текст с блюром', { hideMode: 'blur' });
    const normal = makeText('Обычный текст');
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [target, configured, normal] });

    renderToolbar(target.id);
    const toggle = screen.getByTestId('retell-toggle-mode');
    expect(toggle).toHaveAttribute('aria-label', 'Включить режим скрытия');

    fireEvent.click(toggle);

    expect(useRetellModeStore.getState().active).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(target.id)).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(configured.id)).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(normal.id)).toBe(false);
    expect(useEditorStore.getState().readOnly).toBe(true);

    fireEvent.click(screen.getByTestId('retell-toggle-mode'));

    expect(useRetellModeStore.getState().active).toBe(false);
    expect(useRetellModeStore.getState().hiddenForRetell.size).toBe(0);
    expect(useEditorStore.getState().readOnly).toBe(false);
  });
});

describe('retell mode — collapse rendering', () => {
  it('teacher sees a collapsed block with «Показать текст» and can reveal it on canvas', () => {
    const text = makeText('Свёрнутый текст', { hideMode: 'collapse', hiddenByDefault: true });
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [text] });
    useEditorStore.getState().setReadOnly(true);
    useRetellModeStore.getState().enter({ canControl: true });

    renderTextNode(text.id);

    expect(screen.getByText('Свёрнутый текст')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Показать текст' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`retell-node-toggle-${text.id}`));
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(false);
  });

  it('student cannot reveal a collapsed block', () => {
    const text = makeText('Свёрнутый текст', { hideMode: 'collapse', hiddenByDefault: true });
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [text] });
    useEditorStore.getState().setReadOnly(true);
    useRetellModeStore.getState().enter({ canControl: false });

    renderTextNode(text.id);

    expect(screen.queryByRole('button', { name: 'Показать текст' })).not.toBeInTheDocument();
    act(() => {
      useRetellModeStore.getState().showBlock(text.id);
    });
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
  });

  it('student document renderer collapse has no reveal button', () => {
    const text = makeText('Свёрнутый текст', { hideMode: 'collapse', hiddenByDefault: true });
    const blocks: LessonBlock[] = [text];
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks });
    useRetellModeStore.getState().enter({ canControl: false });

    render(<LessonDocumentRenderer />);

    expect(screen.queryByRole('button', { name: 'Показать текст' })).not.toBeInTheDocument();
  });
});

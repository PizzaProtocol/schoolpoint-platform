import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
// NOTE: intentionally NO mock of '@xyflow/react' — this suite exercises the
// real React Flow StoreUpdater <-> node projection sync. A render loop
// ("Maximum update depth exceeded") would throw out of render/act instead of
// passing silently.
import { CanvasViewport } from './CanvasViewport';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore } from '../model/editorStore';
import { resetRegistry } from '../registry/blockRegistry';
import { registerAllBlocks } from '../registry';

vi.mock('../../../shared/editor/toolbar', () => ({
  EditorToolbar: ({ onAddBlock }: { onAddBlock: (tool: string) => void }) => (
    <>
      <button aria-label="Добавить блок" onClick={() => {}} />
      <div role="menu">
        <div role="menuitem" onClick={() => onAddBlock('TEXT')}>Текст</div>
      </div>
    </>
  ),
}));

vi.mock('../../content-studio/activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: { content: [] }, isLoading: false, error: null }),
  useCreateActivity: () => ({ mutateAsync: vi.fn().mockResolvedValue({ id: 1 }), isPending: false }),
}));

vi.mock('../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: [] }),
}));

vi.mock('../../content-studio/exercises/components/ExerciseLibraryPicker', () => ({
  ExerciseLibraryPicker: () => null,
}));

vi.mock('../../content-studio/activities/utils/activityPayloadHelper', () => ({
  mapExerciseToActivityPayload: (exercise: { id: number; title: string }) => ({
    exerciseId: exercise.id,
    title: exercise.title,
  }),
}));

vi.mock('./QuestionPickerModal', () => ({
  QuestionPickerModal: () => null,
}));

vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    getDocument: vi.fn(),
    saveDraft: vi.fn(),
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn().mockRejectedValue(new Error('no asset in unit test')),
  },
}));

const CONTEXT_VALUE: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 5,
  lessonTitle: 'Урок',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function renderCanvas(): ReturnType<typeof render> {
  return render(
    <LessonEditorContext.Provider value={CONTEXT_VALUE}>
      <CanvasViewport />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  resetRegistry();
  registerAllBlocks();
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

function textNodeRenders(): number {
  const spy = console.log as unknown as { mock: { calls: unknown[][] } };
  return spy.mock.calls.filter((args) => String(args[0]).includes('[TextNode RENDER]')).length;
}

function typeChunk(editor: HTMLElement, html: string): void {
  act(() => {
    editor.innerHTML = html;
    fireEvent.input(editor);
  });
}

describe('CanvasViewport — no update loop on TEXT add/edit (real React Flow)', () => {
  it('adding a TEXT block and typing several chars converges: content kept, selection+focus intact', () => {
    renderCanvas();
    const before = textNodeRenders();
    let blockId!: string;
    act(() => {
      blockId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    });
    expect(blockId).not.toBeNull();
    act(() => {
      useEditorStore.getState().selectBlock(blockId);
      useEditorStore.getState().focusBlock(blockId);
    });
    const editor = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
    expect(editor).not.toBeNull();
    for (const chunk of ['<p>П', '<p>Пр', '<p>При', '<p>Прив', '<p>Приве', '<p>Привет</p>']) {
      typeChunk(editor!, chunk);
    }
    // 1-2. Content survives every keystroke round-trip.
    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(1);
    const text = JSON.stringify((doc.blocks[0].data as { children: unknown }).children);
    expect(text).toContain('Привет');
    // 3. Selection and focus survive editing (no echo wiped them).
    expect(useEditorStore.getState().selectedBlockId).toBe(blockId);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([blockId]);
    expect(useEditorStore.getState().focusedBlockId).toBe(blockId);
    // 6. Bounded churn: a handful of renders per keystroke, far below
    // React's nested-update limit (exact budget guards the loop, the
    // content/selection asserts above guard correctness).
    expect(textNodeRenders() - before).toBeLessThan(120);
  });

  it('selection round-trip (select → clear → select) converges without wiping the document', () => {
    renderCanvas();
    let blockId!: string;
    act(() => {
      blockId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    });
    const editor = (): HTMLElement | null => document.querySelector('[contenteditable="true"]');
    // 4. Selection changes without document edits never loop.
    for (let round = 0; round < 3; round += 1) {
      act(() => {
        useEditorStore.getState().selectManyBlocks([blockId]);
      });
      expect(useEditorStore.getState().selectedBlockIds).toEqual([blockId]);
      act(() => {
        useEditorStore.getState().selectManyBlocks([]);
      });
      expect(useEditorStore.getState().selectedBlockIds).toEqual([]);
    }
    act(() => {
      useEditorStore.getState().selectBlock(blockId);
      useEditorStore.getState().focusBlock(blockId);
    });
    expect(editor()).not.toBeNull();
    typeChunk(editor()!, '<p>После переключений</p>');
    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(1);
    expect(JSON.stringify((doc.blocks[0].data as { children: unknown }).children)).toContain('После переключений');
    expect(useEditorStore.getState().selectedBlockIds).toEqual([blockId]);
  });

  it('deselect echo keeps node identity: no rebuild burst on empty selection', () => {
    renderCanvas();
    let blockId!: string;
    act(() => {
      blockId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    });
    act(() => {
      useEditorStore.getState().selectManyBlocks([blockId]);
    });
    const before = textNodeRenders();
    // 5. A no-op clear on an already-empty selection writes nothing.
    act(() => {
      useEditorStore.getState().selectManyBlocks([]);
    });
    act(() => {
      useEditorStore.getState().selectManyBlocks([]);
    });
    expect(useEditorStore.getState().selectedBlockIds).toEqual([]);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    // No redundant rebuild traffic from repeated no-op echoes.
    expect(textNodeRenders() - before).toBeLessThan(12);
  });
});

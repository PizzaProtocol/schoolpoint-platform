import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { useEditorStore } from '../model/editorStore';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { loadBlockLayouts, saveBlockLayout } from '../model/blockLayout';
import type { QuestionReferenceBlock } from '../model/types';
import { QuestionReferenceNode } from './QuestionReferenceNode';

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    useUpdateNodeInternals: vi.fn(() => vi.fn()),
  };
});

vi.mock('../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => ({
    data: {
      id: 'q-1',
      exerciseId: 99,
      currentVersion: {
        id: 'v-1',
        questionType: 'FILL_GAPS',
        questionText: 'Заполните пропуск',
        title: 'Заполнить пропуски',
        points: 3,
        options: [],
        explanation: 'Пояснение',
        content: {
          content: [
            { type: 'TEXT', value: 'Посмотрите видео и заполните пропуск: ' },
            {
              type: 'YOUTUBE',
              data: {
                url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                videoId: 'dQw4w9WgXcQ',
                title: 'Видео',
                aspectRatio: '16:9',
                controls: true,
                allowFullscreen: true,
              },
            },
            { type: 'INPUT', id: 'gap_1' },
          ],
          inputs: [
            { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['ответ'], caseSensitive: false },
          ],
        },
      },
      publishedVersion: null,
    },
    isLoading: false,
    error: null,
  }),
}));

const lessonCtx: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 734,
  lessonTitle: 'Test',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function questionBlock(): QuestionReferenceBlock {
  return {
    id: 'qr-scale',
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 40, y: 80 },
    data: { activityId: 42, questionId: 'q-1' },
  } as QuestionReferenceBlock;
}

function renderNode(options: {
  width?: number;
  height?: number;
  onQuestionReferenceResize?: (commit: {
    blockId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
    baseWidth: number;
  }) => void;
}) {
  const block = questionBlock();
  return render(
    <ThemeProvider theme={createTheme()}>
      <LessonEditorContext.Provider value={lessonCtx}>
        <QuestionReferenceNode
          {...({
            id: block.id,
            data: {
              kind: 'question_reference',
              blockId: block.id,
              ...(options.onQuestionReferenceResize
                ? { onQuestionReferenceResize: options.onQuestionReferenceResize }
                : {}),
            },
            width: options.width,
            height: options.height,
          } as never)}
        />
      </LessonEditorContext.Provider>
    </ThemeProvider>,
  );
}

describe('QUESTION_REFERENCE — proportional scaling', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
    const block = questionBlock();
    useEditorStore.setState((s) => ({
      document: { ...s.document, blocks: [block] },
      selectedBlockIds: [block.id],
    }));
  });

  it('renders a persisted scaled card with one uniform transform (text, video, gaps together)', () => {
    saveBlockLayout(734, 'qr-scale', {
      x: 40,
      y: 80,
      width: 1290,
      height: 750,
      scale: 1.5,
      baseWidth: 860,
    });

    renderNode({});

    const wrapper = screen.getByTestId('question-youtube-content').closest('[data-canvas-block="question-reference"]') as HTMLElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper.getAttribute('data-question-reference-scale')).toBe('1.5');
    expect(wrapper.getAttribute('data-question-reference-scaled')).toBe('true');
    expect(wrapper.style.width).toBe('1290px');
    expect(wrapper.style.height).toBe('750px');

    const inner = screen.getByTestId('question-reference-scaled-content');
    expect(inner.style.width).toBe('860px');
    expect(inner.style.transform).toBe('scale(1.5)');
    expect(inner.style.transformOrigin).toBe('top left');

    // Both text and the YouTube block live inside the SAME scaled wrapper.
    expect(inner).toContainElement(screen.getByTestId('question-youtube-content'));
    expect(inner).toContainElement(screen.getByTestId('question-card'));
    expect(inner.querySelector('input[data-input-id="gap_1"]')).toBeInTheDocument();
  });

  it('bottom-right drag scales the whole card proportionally and commits layout', () => {
    const onCommit = vi.fn();
    renderNode({ width: 860, height: 500, onQuestionReferenceResize: onCommit });

    const handle = screen.getByTestId('question-reference-resize-handle');
    fireEvent.pointerDown(handle, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 530, clientY: 200 });
    fireEvent.pointerUp(window, { clientX: 530, clientY: 200 });

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith({
      blockId: 'qr-scale',
      x: 40,
      y: 80,
      width: 1290,
      height: 750,
      scale: 1.5,
      baseWidth: 860,
    });

    const wrapper = screen.getByTestId('question-reference-scaled-content').closest('[data-canvas-block="question-reference"]') as HTMLElement;
    expect(wrapper.getAttribute('data-question-reference-scale')).toBe('1.5');
    expect(screen.getByTestId('question-reference-scaled-content').style.transform).toBe('scale(1.5)');
    expect(screen.getByTestId('question-youtube-content')).toBeInTheDocument();
  });

  it('persists scale/baseWidth in the layout overlay and survives load', () => {
    saveBlockLayout(734, 'qr-scale', {
      x: 40,
      y: 80,
      width: 1290,
      height: 750,
      scale: 1.5,
      baseWidth: 860,
    });
    // A position-only save (drag/other overlay write) must not drop scale metadata.
    saveBlockLayout(734, 'qr-scale', { x: 80, y: 120 });

    const stored = loadBlockLayouts(734).get('qr-scale');
    expect(stored).toMatchObject({ x: 80, y: 120, scale: 1.5, baseWidth: 860 });
  });

  it('does not render a resize handle in read-only mode', () => {
    const readOnlyCtx: LessonEditorContextValue = { ...lessonCtx, readOnly: true };
    const block = questionBlock();
    render(
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={readOnlyCtx}>
          <QuestionReferenceNode
            {...({
              id: block.id,
              data: { kind: 'question_reference', blockId: block.id },
              width: 860,
              height: 500,
            } as never)}
          />
        </LessonEditorContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('question-reference-resize-handle')).not.toBeInTheDocument();
  });
});

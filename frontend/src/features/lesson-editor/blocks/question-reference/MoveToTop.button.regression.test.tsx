/**
 * «Переместить наверх» button wiring for QUESTION_REFERENCE.
 *
 * The button is enabled only with a lesson identity and a writable document,
 * and a click commits the canonical position of THIS canvas block (via the
 * shared `commitMoveToTop`) — never the activity/question.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { QuestionReferenceCard } from './QuestionReferenceBlock';
import type { LessonBlock, QuestionReferenceBlock } from '../../model/types';
import { useEditorStore } from '../../model/editorStore';
import { createTextBlock } from '../../model/adapters';
import { INSERTION_PADDING, defaultBlockSizeForType, STACK_GAP } from '../../model/blockLayout';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { BlockMeasurementProvider } from '../../components/BlockMeasurementContext';
import { CanvasVisiblePaneProvider } from '../../components/CanvasVisiblePaneContext';

vi.mock('../../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => ({
    data: {
      id: 'q-1',
      currentVersion: {
        questionType: 'SINGLE_CHOICE',
        questionText: '2 + 2 = ?',
        points: 1,
        options: [{}, {}, {}, {}],
      },
    },
    isLoading: false,
    error: null,
  }),
}));

function questionBlock(y = 500): QuestionReferenceBlock {
  return {
    id: 'qr-1',
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y },
    data: { activityId: 42, questionId: 'q-1' },
  } as QuestionReferenceBlock;
}

function textBlock(id: string, y: number): LessonBlock {
  return { ...createTextBlock(), id, position: { x: 0, y } };
}

const lessonCtx = {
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

function renderCard(block: QuestionReferenceBlock, lessonId: number = lessonCtx.lessonId) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={{ ...lessonCtx, lessonId }}>
          <QuestionReferenceCard block={block} />
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function renderCardWithoutEditor(block: QuestionReferenceBlock) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <QuestionReferenceCard block={block} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

/** Canvas surface present: live rendered sizes are available to the card. */
function renderCardWithMeasurement(
  block: QuestionReferenceBlock,
  sizes: Record<string, { width: number; height: number }>,
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={{ ...lessonCtx }}>
          <BlockMeasurementProvider value={{ measure: (id) => sizes[id], isCanvasBlock: () => true }}>
            <QuestionReferenceCard block={block} />
          </BlockMeasurementProvider>
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

/** Canvas surface present: live visible-pane geometry is available. */
function renderCardWithGeometry(
  block: QuestionReferenceBlock,
  sizes: Record<string, { width: number; height: number }>,
  visible: { x: number; y: number; width: number; height: number },
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={{ ...lessonCtx }}>
          <BlockMeasurementProvider value={{ measure: (id) => sizes[id], isCanvasBlock: () => true }}>
            <CanvasVisiblePaneProvider value={{ lookup: () => visible, paneWidth: visible.width }}>
              <QuestionReferenceCard block={block} />
            </CanvasVisiblePaneProvider>
          </BlockMeasurementProvider>
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('QUESTION_REFERENCE «Переместить наверх» button', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  it('without canvas geometry commits the content-origin fallback', () => {
    const top = textBlock('block-top', 0);
    const block = questionBlock(500);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [top, block] });

    renderCard(block);
    fireEvent.click(screen.getByLabelText('Переместить наверх'));

    // No CanvasVisiblePaneProvider here (isolated card/preview surface): the
    // legacy content origin is occupied by the top TEXT block (floor 120), so
    // the card docks directly below it with the standard gap.
    const moved = useEditorStore.getState().document.blocks.find((b) => b.id === 'qr-1');
    expect(moved?.position).toEqual({
      x: 0,
      y: defaultBlockSizeForType('TEXT').height + STACK_GAP,
    });
  });

  it('uses the live VISIBLE pane origin when the canvas provides it', () => {
    const block = questionBlock(500);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    const visible = { x: 200, y: 100, width: 800, height: 600 };

    renderCardWithGeometry(block, {}, visible);
    fireEvent.click(screen.getByLabelText('Переместить наверх'));

    // Flow x = 0 is off-screen at this camera; the visible pane's padded
    // top-left is (216, 116), independent of the card's previous x.
    const moved = useEditorStore.getState().document.blocks.find((b) => b.id === 'qr-1');
    expect(moved?.position).toEqual({
      x: visible.x + INSERTION_PADDING,
      y: visible.y + INSERTION_PADDING,
    });
  });

  it('uses the live rendered card height when the canvas provides it', () => {
    const top = textBlock('block-top', 0);
    const block = questionBlock(500);
    const lower = textBlock('block-lower', 550);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [top, block, lower] });

    renderCardWithMeasurement(block, {
      'block-top': { width: 320, height: 120 },
      'block-lower': { width: 320, height: 120 },
      'qr-1': { width: 320, height: 500 },
    });
    fireEvent.click(screen.getByLabelText('Переместить наверх'));

    // Real painted height 500: 136–636 overlaps the lower block (550–670), so
    // the card lands at 670 + 16 = 686. The 400 floor would have stopped at 136.
    const moved = useEditorStore.getState().document.blocks.find((b) => b.id === 'qr-1');
    expect(moved?.position).toEqual({ x: 0, y: 550 + 120 + STACK_GAP });
  });

  it('is disabled (and a no-op) while the document is read-only', () => {
    const block = questionBlock(500);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    useEditorStore.getState().setReadOnly(true);

    renderCard(block);
    const button = screen.getByLabelText('Переместить наверх');
    expect(button).toBeDisabled();

    fireEvent.click(button);
    const after = useEditorStore.getState().document.blocks.find((b) => b.id === 'qr-1');
    expect(after?.position).toEqual({ x: 0, y: 500 });
  });

  it('is disabled when there is no lesson identity', () => {
    const block = questionBlock(500);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });

    renderCard(block, null as unknown as number);
    expect(screen.getByLabelText('Переместить наверх')).toBeDisabled();
  });

  it('is not rendered outside the lesson editor', () => {
    const block = questionBlock(500);
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });

    renderCardWithoutEditor(block);
    expect(screen.queryByLabelText('Переместить наверх')).toBeNull();
  });
});

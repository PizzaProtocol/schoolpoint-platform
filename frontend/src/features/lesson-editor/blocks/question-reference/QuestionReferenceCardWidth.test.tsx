/**
 * The text QUESTION_REFERENCE card (INPUT / FILL_GAPS) uses the Canvas
 * WORKING AREA, but with a COMFORTABLE maximum measure.
 *
 * The card was first capped at `min(640px, 92vw)` — a fixed column, so a long
 * task text wrapped into many lines and the card grew very tall. It was then
 * stretched over the WHOLE working area, which made the lines far too long.
 * The width is now: the working area (the pane CSS px ÷ the live zoom — never
 * the browser window), capped at 860 px.
 *
 * The width is expressed in flow units, so:
 * - on a wide canvas the card stops at the comfortable 860 px measure;
 * - on a narrow canvas the card shrinks to what is available (no horizontal
 *   overflow) and keeps its size at every zoom;
 * - the React Flow node measures the real width, so the placement geometry
 *   reserves the same rectangle that is painted (no new intersections).
 *
 * The SENTENCE_BUILDER card and the interactive PDF/Image cards keep their own
 * width — only the shared TEXT card shell changed.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { QuestionReferenceCard } from './QuestionReferenceBlock';
import type { QuestionReferenceBlock } from '../../model/types';
import { useEditorStore } from '../../model/editorStore';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { CanvasVisiblePaneProvider } from '../../components/CanvasVisiblePaneContext';

const state = vi.hoisted(() => ({
  questionType: 'INPUT' as string,
}));

vi.mock('../../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => ({
    data: {
      id: 'q-1',
      exerciseId: null,
      currentVersion: {
        questionType: state.questionType,
        questionText:
          'Очень длинное задание, которое должно занять несколько строк и использовать всю доступную ширину рабочей области.',
        title: 'Заполнить пропуски',
        points: 2,
        options: [],
        content: null,
      },
      publishedVersion: null,
    },
    isLoading: false,
    error: null,
  }),
}));

vi.mock('../../../student/hooks/useStudentQuestion', () => ({
  useStudentQuestion: () => null,
}));

vi.mock('../../../student/hooks/useSubmitAnswer', () => ({
  useSubmitAnswer: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    reset: vi.fn(),
  }),
}));

function questionBlock(id = 'qr-1'): QuestionReferenceBlock {
  return {
    id,
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 42, questionId: 'q-1' },
  } as QuestionReferenceBlock;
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

/**
 * @param paneWidth the Canvas working-area width in FLOW units (pane CSS px ÷
 *   the live zoom) — `null` outside the canvas surface.
 */
function renderCard(paneWidth: number | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider value={lessonCtx}>
          <CanvasVisiblePaneProvider value={{ lookup: () => null, paneWidth }}>
            <QuestionReferenceCard block={questionBlock()} />
          </CanvasVisiblePaneProvider>
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function cardElement(): HTMLElement {
  return screen.getByTestId('question-card');
}

function styleOf(element: HTMLElement, property: string): string {
  return getComputedStyle(element).getPropertyValue(property);
}

describe('QUESTION_REFERENCE card width — the Canvas working area', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
    state.questionType = 'INPUT';
  });

  it('uses the working area, capped at the comfortable measure', () => {
    renderCard(1168);
    const card = cardElement();
    // The card does NOT stretch over the whole working area …
    expect(styleOf(card, 'width')).toBe('860px');
    // The card is never wider than the working area.
    expect(styleOf(card, 'max-width')).toBe('none');
    // The SchoolPoint card style is preserved: padding, rounding, border and
    // the transparent background.
    expect(styleOf(card, 'padding')).toBe('24px');
    expect(styleOf(card, 'border-radius')).toBe('12px');
    expect(styleOf(card, 'border-style')).toBe('solid');
    expect(styleOf(card, 'background-color')).toBe('rgba(0, 0, 0, 0)');
  });

  it('keeps the same measure at every zoom', () => {
    // zoom 0.8 → the pane covers MORE flow units (1200 px ÷ 0.8); the card
    // still stops at the 860 px measure, so its on-screen size scales with
    // the canvas zoom like every other canvas block.
    renderCard(1500);
    expect(styleOf(cardElement(), 'width')).toBe('860px');
  });

  it('shrinks on a narrow working area instead of overflowing', () => {
    renderCard(200);
    const card = cardElement();
    // The available width wins over the 860 px measure.
    expect(styleOf(card, 'width')).toBe('200px');
    // The 260 px floor is dropped, so the card cannot exceed the pane.
    expect(styleOf(card, 'min-width')).toBe('200px');
  });

  it('uses the whole (narrower) working area between the floor and the cap', () => {
    // 700 flow units of working area → the card uses all of them (the cap
    // does not apply), and the text wraps inside it.
    renderCard(700);
    const card = cardElement();
    expect(styleOf(card, 'width')).toBe('700px');
    expect(styleOf(card, 'min-width')).toBe('260px');
  });

  it('keeps its fixed width outside the canvas surface (preview)', () => {
    renderCard(null);
    const card = cardElement();
    // The preview has no working area → the legacy fixed width.
    expect(styleOf(card, 'width')).not.toBe('860px');
    expect(styleOf(card, 'min-width')).toBe('260px');
  });

  it('shows the whole task text — no line clamp, no clipping', () => {
    renderCard(1168);
    const card = cardElement();
    // No line clamp: the computed value is not a number of lines.
    expect(styleOf(card, '-webkit-line-clamp')).not.toMatch(/^\d+$/);
    expect(styleOf(card, 'overflow')).not.toBe('hidden');
    expect(styleOf(card, 'max-height')).not.toMatch(/px$/);
    // The task text is in the DOM.
    expect(
      screen.getByText(/Очень длинное задание, которое должно занять несколько строк/),
    ).toBeTruthy();
  });

  it('does not change the SENTENCE_BUILDER card', () => {
    state.questionType = 'SENTENCE_BUILDER';
    renderCard(1168);
    // The SENTENCE_BUILDER card has its own shell and keeps its own width —
    // it is NOT widened to the working area.
    const sentenceBuilder = screen.getByTestId('question-card-sentence-builder');
    expect(styleOf(sentenceBuilder, 'width')).not.toBe('860px');
    expect(styleOf(sentenceBuilder, 'min-width')).toBe('260px');
    // …and it is not the shared text shell.
    expect(screen.queryByTestId('question-card')).toBeNull();
  });
});

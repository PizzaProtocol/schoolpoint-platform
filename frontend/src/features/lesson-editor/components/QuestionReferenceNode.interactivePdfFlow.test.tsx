import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { useEditorStore } from '../model/editorStore';
import type { QuestionReferenceBlock } from '../model/types';
import { QuestionReferenceNode } from './QuestionReferenceNode';
import { InteractivePdfOverlayLayer } from './InteractivePdfOverlayLayer';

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
        questionType: 'INTERACTIVE_PDF',
        questionText: 'PDF exercise',
        points: 3,
        options: [],
      },
      publishedVersion: null,
    },
    isLoading: false,
    error: null,
  }),
}));

vi.mock('../blocks/question-reference/InteractivePdfCard', () => ({
  InteractivePdfCard: (props: { pinned?: boolean; hidePin?: boolean }) => (
    <div
      data-testid="interactive-pdf-inline-card"
      data-pinned={String(props.pinned)}
      data-hide-pin={String(props.hidePin)}
    />
  ),
}));

function interactivePdfBlock(): QuestionReferenceBlock {
  return {
    id: 'qr-interactive-pdf',
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 42, questionId: 'q-1' },
  } as QuestionReferenceBlock;
}

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>);
}

describe('INTERACTIVE_PDF QUESTION_REFERENCE — inline canvas block', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  it('renders the PDF card inside the normal React Flow node in document flow', () => {
    const block = interactivePdfBlock();
    useEditorStore.setState((s) => ({
      document: { ...s.document, blocks: [block] },
    }));

    renderWithTheme(
      <QuestionReferenceNode
        {...({
          id: block.id,
          data: { kind: 'question_reference', blockId: block.id },
        } as never)}
      />,
    );

    const card = screen.getByTestId('interactive-pdf-inline-card');
    expect(card).toBeInTheDocument();
    expect(card).toHaveAttribute('data-pinned', 'false');
    expect(card).toHaveAttribute('data-hide-pin', 'true');

    const wrapper = card.closest('[data-canvas-block="question-reference"]') as HTMLElement;
    expect(wrapper).not.toBeNull();
    expect(getComputedStyle(wrapper).position).toBe('relative');
    expect(document.querySelector('[data-interactive-pdf-anchor]')).toBeNull();
  });

  it('is not rendered by the overlay layer (no portal/overlay duplicate)', () => {
    const block = interactivePdfBlock();
    useEditorStore.setState((s) => ({
      document: { ...s.document, blocks: [block] },
    }));

    const pinnedArea = document.createElement('div');
    const overlay = document.createElement('div');
    renderWithTheme(
      <InteractivePdfOverlayLayer pinnedAreaEl={pinnedArea} overlayEl={overlay} />,
    );

    expect(screen.queryByTestId('interactive-pdf-inline-card')).toBeNull();
    expect(pinnedArea.childElementCount).toBe(0);
    expect(overlay.childElementCount).toBe(0);
  });
});

import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LessonEditorHeader } from './LessonEditorHeader';
import type { SaveState } from '../hooks/useLessonAutosave';

const navigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  useAcademicContext: () => ({
    programName: 'Программа',
    gradeName: '1 класс',
    subjectName: 'Математика',
  }),
}));

vi.mock('./LessonEditorContext', () => ({
  useLessonEditorContext: () => ({ lessonId: 7, topicId: 5 }),
}));

vi.mock('../model/editorStore', () => ({
  useEditorReadOnly: () => false,
  useEditorDocument: () => ({ schemaVersion: 1, blocks: [] }),
  useCanUndo: () => false,
  useCanRedo: () => false,
  useEditorStore: { getState: () => ({ undo: vi.fn(), redo: vi.fn() }) },
}));

vi.mock('../../../document-export/components/DocumentPreview', () => ({
  DocumentPreview: () => null,
}));

vi.mock('../../../document-export/components/ExportPdfButton', () => ({
  ExportPdfButton: () => null,
}));

vi.mock('../../../document-export/hooks/useDocumentExport', () => ({
  useDocumentExport: () => ({
    document: null,
    isGenerating: false,
    error: null,
    generateFromExercise: vi.fn(),
    generateFromLesson: vi.fn(),
    fetchExerciseFromApi: vi.fn(),
    fetchLessonFromApi: vi.fn(),
    fetchLessonForExport: vi.fn(),
    fetchExerciseForExport: vi.fn(),
  }),
}));

vi.mock('../../../document-export/hooks/usePdfExport', () => ({
  usePdfExport: () => ({
    exportPdf: vi.fn(),
    isExporting: false,
    error: null,
    progress: 0,
  }),
}));

vi.mock('../../../document-export/types/ExportDocument', () => ({
  ExportAudience: { STUDENT: 'STUDENT', TEACHER: 'TEACHER' },
}));

const BASE_PROPS = {
  lessonTitle: 'Урок 1',
  topicTitle: 'Сложение и вычитание чисел в пределах 20',
  published: false,
  archived: false,
  canPublish: true,
  lifecycleBusy: false,
  saveState: 'saved' as SaveState,
  saveError: null,
  onRetrySave: vi.fn(),
  onFlush: vi.fn().mockResolvedValue(true),
  onRunAction: vi.fn().mockResolvedValue(undefined),
  titleValue: 'Урок 1',
  onTitleChange: vi.fn(),
  onTitleCommit: vi.fn(),
  onTitleDiscard: vi.fn(),
  onTitleRetry: vi.fn(),
  titleSaving: false,
  titleSaveError: null,
};

function renderHeader(): void {
  render(<LessonEditorHeader {...BASE_PROPS} />);
}

describe('LessonEditorHeader navigation', () => {
  beforeEach(() => {
    navigate.mockReset();
  });

  it('renders the academic context trail under the title', () => {
    renderHeader();
    expect(screen.getByText('1 класс · Математика · Сложение и вычитание чисел в пределах 20')).toBeInTheDocument();
  });

  it('back button navigates to the topic lessons list', async () => {
    const user = userEvent.setup();
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Назад к уроку' }));
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/content/topics/5/lessons');
    });
  });
});

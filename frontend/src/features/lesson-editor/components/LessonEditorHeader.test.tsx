import { describe, expect, it, beforeEach, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LessonEditorHeader } from './LessonEditorHeader';
import type { SaveState } from '../hooks/useLessonAutosave';
import type { LessonStatus } from '../../content-studio/lessons/types/Lesson';
import { ApiError } from '@/shared/api/errors/ApiError';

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

const notifier = vi.hoisted(() => ({
  notify: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock('@/app/providers/NotifierProvider', () => ({
  useNotifier: () => ({ notify: notifier.notify, notifyError: notifier.notifyError }),
}));

const editorContext = vi.hoisted(() => ({ readOnly: false }));

const headerCallbacks = vi.hoisted(() => ({
  onFlush: vi.fn().mockResolvedValue(true),
  onRunAction: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('./LessonEditorContext', () => ({
  useLessonEditorContext: () => ({ lessonId: 7, topicId: 5, readOnly: editorContext.readOnly }),
}));

vi.mock('../model/editorStore', () => ({
  useEditorReadOnly: () => false,
  useEditorDocument: () => ({ schemaVersion: 1, blocks: [] }),
  useCanUndo: () => false,
  useCanRedo: () => false,
  useEditorStore: { getState: () => ({ undo: vi.fn(), redo: vi.fn() }) },
}));

vi.mock('../../document-export/components/DocumentPreview', () => ({
  DocumentPreview: () => null,
}));

vi.mock('../../document-export/components/ExportPdfButton', () => ({
  ExportPdfButton: () => null,
}));

vi.mock('../../document-export/hooks/useDocumentExport', () => ({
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

vi.mock('../../document-export/hooks/usePdfExport', () => ({
  usePdfExport: () => ({
    exportPdf: vi.fn(),
    isExporting: false,
    error: null,
    progress: 0,
  }),
}));

vi.mock('../../document-export/types/ExportDocument', () => ({
  ExportAudience: { STUDENT: 'STUDENT', TEACHER: 'TEACHER' },
}));

const BASE_PROPS = {
  lessonTitle: 'Урок 1',
  topicTitle: 'Сложение и вычитание чисел в пределах 20',
  status: 'DRAFT' as LessonStatus | null,
  canPublish: true,
  lifecycleBusy: false,
  saveState: 'saved' as SaveState,
  saveError: null,
  onRetrySave: vi.fn(),
  onFlush: headerCallbacks.onFlush,
  onRunAction: headerCallbacks.onRunAction,
  isDirty: false,
  draftDocumentVersion: null,
  publishedVersion: null,
  titleValue: 'Урок 1',
  onTitleChange: vi.fn(),
  onTitleCommit: vi.fn(),
  onTitleDiscard: vi.fn(),
  onTitleRetry: vi.fn(),
  titleSaving: false,
  titleSaveError: null,
};

function renderHeader(overrides: Partial<ComponentProps<typeof LessonEditorHeader>> = {}): void {
  render(<LessonEditorHeader {...BASE_PROPS} {...overrides} />);
}

describe('LessonEditorHeader navigation', () => {
  beforeEach(() => {
    navigate.mockReset();
    editorContext.readOnly = false;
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

  it('renders «Сбросить вид» and calls the reset handler', async () => {
    const user = userEvent.setup();
    const onResetView = vi.fn();
    renderHeader({ onResetView });
    await user.click(screen.getByRole('button', { name: 'Сбросить вид' }));
    expect(onResetView).toHaveBeenCalledTimes(1);
  });
});

describe('LessonEditorHeader lifecycle status (server lesson.status)', () => {
  beforeEach(() => {
    navigate.mockReset();
    editorContext.readOnly = false;
  });

  it('черновик: бейдж «Черновик» и доступная кнопка «Опубликовать»', () => {
    renderHeader({ status: 'DRAFT' });
    expect(screen.getByText('Черновик')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Опубликовать/ })).toBeInTheDocument();
  });

  it('опубликованный урок: бейдж «Опубликован», действие публикации сохранено', async () => {
    const user = userEvent.setup();
    renderHeader({ status: 'PUBLISHED' });

    expect(screen.getByText('Опубликован')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Опубликовать/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(await screen.findByRole('menuitem', { name: 'Снять с публикации' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'В архив' })).toBeInTheDocument();
  });

  it('архивный урок: бейдж «В архиве», кнопки «Опубликовать» нет', () => {
    renderHeader({ status: 'ARCHIVED' });
    expect(screen.getByText('В архиве')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Опубликовать/ })).toBeNull();
  });

  it('архивный урок: в меню «Восстановить» и нет «В архив»', async () => {
    const user = userEvent.setup();
    renderHeader({ status: 'ARCHIVED' });

    await user.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(await screen.findByRole('menuitem', { name: 'Восстановить' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'В архив' })).toBeNull();
  });

  it('архивный урок: название не редактируется даже при readOnly=false', () => {
    renderHeader({ status: 'ARCHIVED' });
    // Заголовок выводится текстом (без возможности правки) — клик не открывает поле ввода.
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('незагруженный статус: бейдж не показывается, lifecycle-действия не предлагаются', () => {
    renderHeader({ status: null });
    expect(screen.queryByText('Черновик')).toBeNull();
    expect(screen.queryByText('В архиве')).toBeNull();
    expect(screen.queryByRole('button', { name: /Опубликовать/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Дополнительные действия' })).toBeNull();
  });
});

describe('LessonEditorHeader — публикация (нет изменений / flush / ошибки)', () => {
  beforeEach(() => {
    navigate.mockReset();
    editorContext.readOnly = false;
    notifier.notify.mockClear();
    notifier.notifyError.mockClear();
    headerCallbacks.onFlush.mockClear();
    headerCallbacks.onRunAction.mockClear();
  });

  it('опубликованный урок без изменений: кнопка дизейблена с tooltip', async () => {
    renderHeader({
      status: 'PUBLISHED',
      isDirty: false,
      draftDocumentVersion: 3,
      publishedVersion: 3,
    });
    const btn = screen.getByRole('button', { name: /Опубликовать/ });
    expect(btn).toBeDisabled();
    // Tooltip с сообщением об отсутствии изменений — текст 팝овера рендерится при наведении на обёртку Tooltip.
    const tooltipWrapper = btn.closest('[role="tooltip"]')?.parentElement ?? btn.parentElement;
    fireEvent.mouseOver(tooltipWrapper);
    expect(await screen.findByText('Нет изменений для публикации')).toBeInTheDocument();
  });

  it('опубликованный урок с неопубликованными изменениями: кнопка активна', () => {
    renderHeader({
      status: 'PUBLISHED',
      isDirty: true,
      draftDocumentVersion: 3,
      publishedVersion: 3,
    });
    const btn = screen.getByRole('button', { name: /Опубликовать/ });
    expect(btn).not.toBeDisabled();
  });

  it('опубликованный урок, draftVersion !== publishedVersion: кнопка активна', () => {
    renderHeader({
      status: 'PUBLISHED',
      isDirty: false,
      draftDocumentVersion: 4,
      publishedVersion: 3,
    });
    const btn = screen.getByRole('button', { name: /Опубликовать/ });
    expect(btn).not.toBeDisabled();
  });

  it('черновик (publishedVersion === null): кнопка активна', () => {
    renderHeader({
      status: 'DRAFT',
      isDirty: false,
      draftDocumentVersion: null,
      publishedVersion: null,
    });
    const btn = screen.getByRole('button', { name: /Опубликовать/ });
    expect(btn).not.toBeDisabled();
  });

  it('при клике на Опубликовать сначала выполняется flush, затем onRunAction', async () => {
    const user = userEvent.setup();
    renderHeader({
      status: 'DRAFT',
      isDirty: true,
      draftDocumentVersion: 1,
      publishedVersion: null,
    });
    await user.click(screen.getByRole('button', { name: /Опубликовать/ }));
    // Подтверждаем в диалоге
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Опубликовать/ }));
    expect(headerCallbacks.onFlush).toHaveBeenCalled();
    expect(headerCallbacks.onRunAction).toHaveBeenCalledWith('publish');
    // flush должен быть вызван до onRunAction
    expect(headerCallbacks.onFlush.mock.invocationCallOrder[0]).toBeLessThan(
      headerCallbacks.onRunAction.mock.invocationCallOrder[0],
    );
  });

  it('если onFlush() вернул false: onRunAction не вызывается, ошибка сохранения', async () => {
    headerCallbacks.onFlush.mockResolvedValueOnce(false);
    const user = userEvent.setup();
    renderHeader({
      status: 'DRAFT',
      isDirty: true,
      draftDocumentVersion: 1,
      publishedVersion: null,
    });
    await user.click(screen.getByRole('button', { name: /Опубликовать/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Опубликовать/ }));
    await waitFor(() => {
      expect(headerCallbacks.onRunAction).not.toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(notifier.notifyError).toHaveBeenCalledWith('Не удалось сохранить изменения перед публикацией');
    });
  });

  it('400 «No changes to publish»: info toast, без Uncaught', async () => {
    const error = new ApiError({ status: 400, code: 'HTTP_400', message: 'No changes to publish: draft v2993 matches the published version', timestamp: '2026-01-01T00:00:00Z' });
    headerCallbacks.onRunAction.mockRejectedValueOnce(error);
    const user = userEvent.setup();
    renderHeader({
      status: 'DRAFT',
      isDirty: false,
      draftDocumentVersion: null,
      publishedVersion: null,
    });
    await user.click(screen.getByRole('button', { name: /Опубликовать/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Опубликовать/ }));
    await waitFor(() => {
      expect(notifier.notify).toHaveBeenCalledWith('Нет изменений для публикации', 'info');
    });
    expect(notifier.notifyError).not.toHaveBeenCalled();
  });

  it('другая ошибка публикации: error toast', async () => {
    const error = new ApiError({ status: 500, code: 'HTTP_500', message: 'Внутренняя ошибка сервера', timestamp: '2026-01-01T00:00:00Z' });
    headerCallbacks.onRunAction.mockRejectedValueOnce(error);
    const user = userEvent.setup();
    renderHeader({
      status: 'DRAFT',
      isDirty: false,
      draftDocumentVersion: null,
      publishedVersion: null,
    });
    await user.click(screen.getByRole('button', { name: /Опубликовать/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Опубликовать/ }));
    await waitFor(() => {
      expect(notifier.notifyError).toHaveBeenCalledWith('Внутренняя ошибка сервера');
    });
    expect(notifier.notify).not.toHaveBeenCalled();
  });
});

describe('LessonEditorHeader — no retell buttons in header', () => {
  beforeEach(() => {
    navigate.mockReset();
    editorContext.readOnly = false;
  });

  it('never renders the retell button (retell controls live on the text toolbar)', () => {
    renderHeader();
    expect(screen.queryByRole('button', { name: /скрытия/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('lesson-toggle-retell')).toBeNull();
    expect(screen.queryByTestId('lesson-retell-hide-all')).toBeNull();
    expect(screen.queryByTestId('lesson-retell-show-all')).toBeNull();
  });

  it('students never see retell controls', () => {
    renderHeader();
    expect(screen.queryByRole('button', { name: /скрытия/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Скрыть все' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Показать все' })).not.toBeInTheDocument();
  });
});


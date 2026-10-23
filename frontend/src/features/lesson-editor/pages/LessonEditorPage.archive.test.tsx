import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LessonEditorPage } from './LessonEditorPage';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { useEditorStore } from '../model/editorStore';
import type { LessonStatus } from '../../content-studio/lessons/types/Lesson';

/**
 * Интеграция страницы редактора с серверным lifecycle-статусом урока.
 *
 * Страница обязана брать статус из `useLesson` (lesson.status), а не из
 * локального состояния мутаций: архивный урок, открытый прямым URL, должен
 * сразу оказаться в read-only без кнопки «Опубликовать».
 */
const h = vi.hoisted(() => ({
  routeParams: { topicId: '1', lessonId: '1' },
  lessons: { '1': 'ARCHIVED', '2': 'DRAFT' } as Record<string, LessonStatus | undefined>,
  autosaveEnabled: undefined as boolean | undefined,
  titleAutosaveEnabled: undefined as boolean | undefined,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => h.routeParams,
  useLocation: () => ({ pathname: '/content/topics/1/lessons/1/edit' }),
  useBlocker: () => ({ state: 'unblocked', proceed: vi.fn(), reset: vi.fn() }),
}));

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  useIsAcademicContextReadOnly: () => false,
}));

vi.mock('@/shared/rbac', () => ({
  PermissionCode: {
    LESSON_EDIT: 'LESSON_EDIT',
    LESSON_PUBLISH: 'LESSON_PUBLISH',
    LESSON_ARCHIVE: 'LESSON_ARCHIVE',
    LESSON_RESTORE: 'LESSON_RESTORE',
  },
  usePermissions: () => ({ hasPermission: () => true }),
}));

vi.mock('../../content-studio/lessons/hooks/useLessons', () => ({
  useLesson: (_topicId: number | null, id: number | null) => {
    const status = id != null ? h.lessons[String(id)] : undefined;
    if (status == null) return { data: undefined, isLoading: false };
    return {
      data: {
        id: id ?? 0,
        topicId: 1,
        topicTitle: 'Тема',
        code: 'LES-000141',
        title: 'Present Simple(Test)',
        description: null,
        estimatedMinutes: null,
        sortOrder: 1,
        status,
        currentVersion: 4,
        publishedVersion: status === 'DRAFT' ? null : 3,
        snapshotId: null,
        activities: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        version: 0,
      },
      isLoading: false,
    };
  },
}));

vi.mock('../hooks/useLessonDocument', () => ({
  useLessonDocument: () => ({ data: undefined }),
}));

vi.mock('../hooks/useLessonAutosave', () => ({
  useLessonAutosave: (options: { enabled?: boolean }) => {
    h.autosaveEnabled = options.enabled;
    return {
      saveState: 'idle',
      hasUnsavedChanges: false,
      lastError: null,
      conflict: null,
      lastSavedAt: null,
      flush: vi.fn().mockResolvedValue(true),
      retrySave: vi.fn(),
      resolveKeepMine: vi.fn(),
      resolveLoadServer: vi.fn(),
      setExpectedVersion: vi.fn(),
      syncServerVersion: vi.fn(),
      discardChanges: vi.fn(),
    };
  },
}));

vi.mock('../hooks/useLessonTitleAutosave', () => ({
  useLessonTitleAutosave: (options: { enabled?: boolean }) => {
    h.titleAutosaveEnabled = options.enabled;
    return {
      value: 'Present Simple(Test)',
      serverValue: 'Present Simple(Test)',
      saving: false,
      error: null,
      setValue: vi.fn(),
      flush: vi.fn(),
      discard: vi.fn(),
      retry: vi.fn(),
    };
  },
}));

vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    publish: vi.fn(),
    unpublish: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
    saveDraft: vi.fn(),
    getDocument: vi.fn(),
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn(),
  },
}));

vi.mock('../components/LessonEditor', async () => {
  const { useLessonEditorContext } = await import('../components/LessonEditorContext');
  return {
    LessonEditor: () => {
      const ctx = useLessonEditorContext();
      return createElement('div', {
        'data-testid': 'editor-context',
        'data-readonly': String(ctx.readOnly),
        'data-disabled': String(ctx.disabled),
      });
    },
  };
});

vi.mock('../components/LessonEditorHeader', () => ({
  LessonEditorHeader: (props: {
    status: LessonStatus | null;
    onRunAction: (action: 'publish' | 'unpublish' | 'archive' | 'restore') => Promise<void>;
  }) =>
    createElement('div', { 'data-testid': 'editor-header', 'data-status': String(props.status) }, [
      createElement(
        'button',
        { key: 'restore', 'data-testid': 'run-restore', onClick: () => void props.onRunAction('restore') },
        'restore',
      ),
    ]),
  UNTITLED_TITLE_PLACEHOLDER: 'Без названия',
}));

vi.mock('../components/ConflictDialog', () => ({ ConflictDialog: () => null }));
vi.mock('../components/UnsavedChangesDialog', () => ({ UnsavedChangesDialog: () => null }));
vi.mock('../components/PdfFullscreenPortal', () => ({ PdfFullscreenPortal: () => null }));

function renderPage(): ReturnType<typeof render> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    createElement(QueryClientProvider, { client }, createElement(LessonEditorPage)),
  );
}

function readContext(): { readOnly: string; disabled: string } {
  const node = screen.getByTestId('editor-context');
  return {
    readOnly: node.getAttribute('data-readonly') ?? '',
    disabled: node.getAttribute('data-disabled') ?? '',
  };
}

function readHeaderStatus(): string {
  return screen.getByTestId('editor-header').getAttribute('data-status') ?? '';
}

beforeEach(() => {
  vi.clearAllMocks();
  h.routeParams.lessonId = '1';
  h.lessons['1'] = 'ARCHIVED';
  h.lessons['2'] = 'DRAFT';
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

afterEach(() => {
  useEditorStore.getState().reset();
});

describe('LessonEditorPage — архивный урок (lesson.status = ARCHIVED)', () => {
  it('переводит редактор в read-only и отключает autosave документа и названия', () => {
    renderPage();

    expect(readHeaderStatus()).toBe('ARCHIVED');
    expect(readContext().readOnly).toBe('true');
    expect(readContext().disabled).toBe('true');
    expect(h.autosaveEnabled).toBe(false);
    expect(h.titleAutosaveEnabled).toBe(false);
    expect(useEditorStore.getState().readOnly).toBe(true);
  });

  it('не показывает «Черновик» для архивного урока', () => {
    renderPage();
    expect(screen.queryByText('Черновик')).toBeNull();
  });

  it('восстановление возвращает доступность без перезагрузки страницы', async () => {
    // Backend отвечает подтверждённым статусом (LessonResponse.status).
    vi.mocked(lessonDocumentApi.restore).mockResolvedValue({
      id: 1,
      topicId: 1,
      topicTitle: 'Тема',
      code: 'LES-000141',
      title: 'Present Simple(Test)',
      description: null,
      estimatedMinutes: null,
      sortOrder: 1,
      status: 'PUBLISHED',
      currentVersion: 4,
      publishedVersion: 3,
      snapshotId: null,
      activities: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      version: 0,
    });

    renderPage();
    expect(readContext().readOnly).toBe('true');
    expect(h.autosaveEnabled).toBe(false);

    await act(async () => {
      screen.getByTestId('run-restore').click();
    });

    expect(lessonDocumentApi.restore).toHaveBeenCalledTimes(1);
    expect(readHeaderStatus()).toBe('PUBLISHED');
    expect(readContext().readOnly).toBe('false');
    expect(readContext().disabled).toBe('false');
    expect(h.autosaveEnabled).toBe(true);
    expect(h.titleAutosaveEnabled).toBe(true);
  });
});

describe('LessonEditorPage — статус ещё не загружен (fail closed)', () => {
  it('до прихода lesson.status редактор остаётся read-only', () => {
    // Урок ещё не загружен: `lesson.status` неизвестен. Отсутствие статуса не
    // равно DRAFT — опасные действия не разрешаются по умолчанию.
    h.lessons['1'] = undefined;

    renderPage();

    expect(readHeaderStatus()).toBe('null');
    expect(readContext().readOnly).toBe('true');
    expect(readContext().disabled).toBe('true');
    expect(h.autosaveEnabled).toBe(false);
    expect(h.titleAutosaveEnabled).toBe(false);
    expect(useEditorStore.getState().readOnly).toBe(true);
  });
});

describe('LessonEditorPage — обычные уроки не ломаются', () => {
  it('DRAFT: редактирование сохранено, autosave включён', () => {
    h.lessons['1'] = 'DRAFT';
    renderPage();

    expect(readHeaderStatus()).toBe('DRAFT');
    expect(readContext().readOnly).toBe('false');
    expect(h.autosaveEnabled).toBe(true);
    expect(h.titleAutosaveEnabled).toBe(true);
    expect(useEditorStore.getState().readOnly).toBe(false);
  });

  it('PUBLISHED: существующее поведение редактирования сохранено', () => {
    h.lessons['1'] = 'PUBLISHED';
    renderPage();

    expect(readHeaderStatus()).toBe('PUBLISHED');
    expect(readContext().readOnly).toBe('false');
    expect(h.autosaveEnabled).toBe(true);
    expect(h.titleAutosaveEnabled).toBe(true);
  });
});

describe('LessonEditorPage — смена урока', () => {
  it('статус предыдущего урока не используется для нового', () => {
    const { rerender } = renderPage();
    expect(readHeaderStatus()).toBe('ARCHIVED');
    expect(readContext().readOnly).toBe('true');

    h.routeParams.lessonId = '2';
    act(() => {
      rerender(
        createElement(
          QueryClientProvider,
          { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
          createElement(LessonEditorPage),
        ),
      );
    });

    expect(readHeaderStatus()).toBe('DRAFT');
    expect(readContext().readOnly).toBe('false');
    expect(h.autosaveEnabled).toBe(true);
  });
});

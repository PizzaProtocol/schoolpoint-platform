import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDocumentExport } from './useDocumentExport';

const notifyError = vi.hoisted(() => vi.fn());

// The shared notifier is the single place where the user sees the failure.
vi.mock('@/app/providers/NotifierProvider', () => ({
  useOptionalNotifier: () => ({ notify: vi.fn(), notifySuccess: vi.fn(), notifyError }),
}));

const getLessonExportDocument = vi.hoisted(() => vi.fn());
const getExerciseExportDocument = vi.hoisted(() => vi.fn());

vi.mock('../api/documentExportApi', () => ({
  documentExportApi: {
    getLessonExportDocument,
    getExerciseExportDocument,
  },
}));

const DOC = {
  kind: 'lesson' as const,
  title: 'Урок',
  blocks: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useDocumentExport — получение данных документа для экспорта', () => {
  it('успешная загрузка: документ возвращается, сообщения об ошибке нет', async () => {
    getLessonExportDocument.mockResolvedValue(DOC);

    const { result } = renderHook(() => useDocumentExport({ kind: 'lesson', audience: 'STUDENT' }));
    let doc: unknown;
    await act(async () => {
      doc = await result.current.fetchLessonForExport(42, 'STUDENT', 7);
    });

    expect(doc).toBe(DOC);
    expect(getLessonExportDocument).toHaveBeenCalledWith(42, 'STUDENT', 7);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('сбой загрузки: пользователь получает понятное сообщение', async () => {
    // Регрессия: ошибка получения документа подавлялась — вызывающий код видел
    // только `null`, и экспорт заканчивался без файла и без объяснения.
    getLessonExportDocument.mockRejectedValue(new Error('Request failed with status code 500'));

    const { result } = renderHook(() => useDocumentExport({ kind: 'lesson', audience: 'STUDENT' }));
    let doc: unknown = 'not called';
    await act(async () => {
      doc = await result.current.fetchLessonForExport(42, 'STUDENT', 7);
    });

    expect(doc).toBeNull();
    expect(notifyError).toHaveBeenCalledTimes(1);
    const message = notifyError.mock.calls[0][0] as string;
    expect(message).toContain('Не удалось создать PDF');
    // Технические детали пользователю не показываются.
    expect(message).not.toContain('500');
    expect(message).not.toContain('export-document');
    expect(message).not.toContain('Request failed');
  });

  it('сбой загрузки задания: пользователь получает понятное сообщение', async () => {
    getExerciseExportDocument.mockRejectedValue(new Error('Network Error'));

    const { result } = renderHook(() => useDocumentExport({ kind: 'exercise', audience: 'STUDENT' }));
    let doc: unknown = 'not called';
    await act(async () => {
      doc = await result.current.fetchExerciseForExport(42, 'STUDENT');
    });

    expect(doc).toBeNull();
    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(notifyError.mock.calls[0][0]).toContain('Не удалось создать PDF');
  });

  it('повторная попытка после сбоя снова работает', async () => {
    getLessonExportDocument.mockRejectedValueOnce(new Error('boom'));
    getLessonExportDocument.mockResolvedValueOnce(DOC);

    const { result } = renderHook(() => useDocumentExport({ kind: 'lesson', audience: 'STUDENT' }));

    await act(async () => {
      await result.current.fetchLessonForExport(42, 'STUDENT', 7);
    });
    expect(notifyError).toHaveBeenCalledTimes(1);

    let doc: unknown = null;
    await act(async () => {
      doc = await result.current.fetchLessonForExport(42, 'STUDENT', 7);
    });

    expect(doc).toBe(DOC);
    expect(notifyError).toHaveBeenCalledTimes(1);
  });
});

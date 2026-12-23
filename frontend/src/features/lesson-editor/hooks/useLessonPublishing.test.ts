import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLessonPublishing } from './useLessonPublishing';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import type { Lesson, LessonStatus } from '../../content-studio/lessons/types/Lesson';

vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    publish: vi.fn(),
    unpublish: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
  },
}));

const publishMock = vi.mocked(lessonDocumentApi.publish);
const unpublishMock = vi.mocked(lessonDocumentApi.unpublish);
const archiveMock = vi.mocked(lessonDocumentApi.archive);
const restoreMock = vi.mocked(lessonDocumentApi.restore);

function lessonFixture(status: LessonStatus): Lesson {
  return {
    id: 1,
    topicId: 1,
    topicTitle: 'Тема',
    code: 'LES-000001',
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
  };
}

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function QueryWrapper({ children }: { children: React.ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  publishMock.mockResolvedValue(lessonFixture('PUBLISHED'));
  unpublishMock.mockResolvedValue(lessonFixture('DRAFT'));
  archiveMock.mockResolvedValue(lessonFixture('ARCHIVED'));
  restoreMock.mockResolvedValue(lessonFixture('PUBLISHED'));
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('useLessonPublishing — серверный lesson.status как источник истины', () => {
  it('ARCHIVED → archived=true, published=false', () => {
    const { result } = renderHook(() => useLessonPublishing(1, 1, 'ARCHIVED'), { wrapper: createWrapper() });
    expect(result.current.status).toBe('ARCHIVED');
    expect(result.current.archived).toBe(true);
    expect(result.current.published).toBe(false);
  });

  it('PUBLISHED → published=true, archived=false', () => {
    const { result } = renderHook(() => useLessonPublishing(1, 1, 'PUBLISHED'), { wrapper: createWrapper() });
    expect(result.current.status).toBe('PUBLISHED');
    expect(result.current.published).toBe(true);
    expect(result.current.archived).toBe(false);
  });

  it('DRAFT → оба флага false', () => {
    const { result } = renderHook(() => useLessonPublishing(1, 1, 'DRAFT'), { wrapper: createWrapper() });
    expect(result.current.status).toBe('DRAFT');
    expect(result.current.published).toBe(false);
    expect(result.current.archived).toBe(false);
  });

  it('незагруженный статус не считается подтверждённым черновиком и применяется при загрузке', () => {
    const { result, rerender } = renderHook(
      ({ status }: { status: LessonStatus | undefined }) => useLessonPublishing(1, 1, status),
      { initialProps: { status: undefined as LessonStatus | undefined }, wrapper: createWrapper() },
    );

    // Статус ещё неизвестен — подтверждённого DRAFT нет.
    expect(result.current.status).toBeNull();
    expect(result.current.published).toBe(false);
    expect(result.current.archived).toBe(false);

    rerender({ status: 'ARCHIVED' });

    expect(result.current.status).toBe('ARCHIVED');
    expect(result.current.archived).toBe(true);
  });

  it('успешная мутация применяет подтверждённый сервером статус', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useLessonPublishing(1, 1, 'DRAFT'), { wrapper });
    expect(result.current.archived).toBe(false);

    await act(async () => {
      await result.current.archive();
    });

    expect(archiveMock).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('ARCHIVED');
    expect(result.current.archived).toBe(true);
    expect(result.current.published).toBe(false);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'lessons', 'by-topic', 1, undefined] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'dashboard'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'programs'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'program-grade-subjects'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'topics'] });
  });

  it('восстановление отражает актуальный серверный статус', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useLessonPublishing(1, 1, 'ARCHIVED'), { wrapper });
    expect(result.current.archived).toBe(true);

    await act(async () => {
      await result.current.restore();
    });

    expect(result.current.status).toBe('PUBLISHED');
    expect(result.current.archived).toBe(false);
    expect(result.current.published).toBe(true);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'lessons', 'by-topic', 1, undefined] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'dashboard'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'programs'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'program-grade-subjects'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'topics'] });
  });

  it('ошибка мутации не показывает неподтверждённое сервером состояние', async () => {
    const { result } = renderHook(() => useLessonPublishing(1, 1, 'DRAFT'), { wrapper: createWrapper() });
    archiveMock.mockRejectedValueOnce(new Error('boom'));

    await act(async () => {
      await expect(result.current.archive()).rejects.toThrow('boom');
    });

    expect(result.current.status).toBe('DRAFT');
    expect(result.current.archived).toBe(false);
    expect(result.current.lastReason).toBe('boom');
  });

  it('устаревшее значение кэша не затирает подтверждённый результат мутации', async () => {
    const { result, rerender } = renderHook(
      ({ status }: { status: LessonStatus | undefined }) => useLessonPublishing(1, 1, status),
      { initialProps: { status: 'PUBLISHED' as LessonStatus | undefined }, wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.archive();
    });
    expect(result.current.status).toBe('ARCHIVED');

    // Кэш отдаёт значение ДО мутации — подтверждённый результат должен выжить.
    rerender({ status: 'PUBLISHED' });
    expect(result.current.status).toBe('ARCHIVED');
    expect(result.current.archived).toBe(true);

    // Сервер подтвердил результат мутации — значение совпадает, override снят.
    rerender({ status: 'ARCHIVED' });
    expect(result.current.status).toBe('ARCHIVED');
    expect(result.current.archived).toBe(true);
  });

  it('смена урока не переносит статус предыдущего урока', () => {
    const { result, rerender } = renderHook(
      ({ lessonId, status }: { lessonId: number; status: LessonStatus | undefined }) =>
        useLessonPublishing(1, lessonId, status),
      { initialProps: { lessonId: 1, status: 'ARCHIVED' as LessonStatus | undefined }, wrapper: createWrapper() },
    );
    expect(result.current.archived).toBe(true);

    // Новый урок: его статус ещё не загружен — состояние прошлого не переносится.
    rerender({ lessonId: 2, status: undefined });
    expect(result.current.status).toBeNull();
    expect(result.current.archived).toBe(false);

    rerender({ lessonId: 2, status: 'DRAFT' });
    expect(result.current.status).toBe('DRAFT');
    expect(result.current.archived).toBe(false);
    expect(result.current.published).toBe(false);
  });
});

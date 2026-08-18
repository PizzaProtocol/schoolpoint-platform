import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useLessonTitleAutosave, TITLE_AUTOSAVE_DEBOUNCE_MS } from './useLessonTitleAutosave';

const fixture = vi.hoisted(() => {
  const mutate = vi.fn();
  // Стабильная identity (как у реального useMutation): без неё эффекты
  // размонтирования перезапускались бы на каждом render.
  const patchLessonResult = { mutate, isPending: false };
  return { mutate, patchLessonResult };
});

vi.mock('../../content-studio/lessons/hooks/useLessons', () => ({
  usePatchLesson: () => fixture.patchLessonResult,
}));

const PROPS = { topicId: 1, lessonId: 2 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useLessonTitleAutosave', () => {
  it('не отправляет PATCH при отсутствии изменений', () => {
    const { result } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: 'Тема' }));
    act(() => result.current.setValue('Тема'));
    vi.advanceTimersByTime(TITLE_AUTOSAVE_DEBOUNCE_MS * 2);
    expect(fixture.mutate).not.toHaveBeenCalled();
  });

  it('не отправляет whitespace-only значение', () => {
    const { result } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: null }));
    act(() => result.current.setValue('   '));
    vi.advanceTimersByTime(TITLE_AUTOSAVE_DEBOUNCE_MS * 2);
    expect(fixture.mutate).not.toHaveBeenCalled();
  });

  it('debounce объединяет печать в один PATCH {title} (latest wins)', () => {
    const { result } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: null }));
    act(() => result.current.setValue('Слож'));
    act(() => result.current.setValue('Сложе'));
    act(() => result.current.setValue('Сложение'));
    act(() => result.current.flush());

    expect(fixture.mutate).toHaveBeenCalledTimes(1);
    expect(fixture.mutate.mock.calls[0][0]).toEqual({ title: 'Сложение' });
  });

  it('debounce: правки в пределах окна отправляются один раз', () => {
    const { result } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: null }));
    act(() => result.current.setValue('A'));
    act(() => result.current.setValue('AB'));
    vi.advanceTimersByTime(TITLE_AUTOSAVE_DEBOUNCE_MS + 50);
    expect(fixture.mutate).toHaveBeenCalledTimes(1);
    expect(fixture.mutate.mock.calls[0][0]).toEqual({ title: 'AB' });
  });

  it('устаревший success не перезаписывает более свежую правку', () => {
    const { result, rerender } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: null }));
    act(() => result.current.setValue('Старый'));
    vi.advanceTimersByTime(TITLE_AUTOSAVE_DEBOUNCE_MS + 50);

    const [firstPayload, firstHandlers] = fixture.mutate.mock.calls[0];
    expect(firstPayload).toEqual({ title: 'Старый' });

    // Пользователь продолжает печатать — уходит второй запрос
    act(() => result.current.setValue('Новый'));
    vi.advanceTimersByTime(TITLE_AUTOSAVE_DEBOUNCE_MS + 50);
    expect(fixture.mutate).toHaveBeenCalledTimes(2);

    // Ответы приходят НЕ по порядку: сначала старый, потом новый
    act(() => firstHandlers.onSuccess());
    act(() => rerender());
    expect(result.current.serverValue).toBeNull();

    const [, secondHandlers] = fixture.mutate.mock.calls[1];
    act(() => secondHandlers.onSuccess());
    act(() => rerender());
    expect(result.current.serverValue).toBe('Новый');
    expect(result.current.value).toBe('Новый');
  });

  it('discard() отменяет локальные правки и возвращает серверное значение', () => {
    const { result } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: 'Серверное' }));
    act(() => result.current.setValue('Черновик'));
    act(() => result.current.discard());
    vi.advanceTimersByTime(TITLE_AUTOSAVE_DEBOUNCE_MS * 2);

    expect(result.current.value).toBe('Серверное');
    expect(fixture.mutate).not.toHaveBeenCalled();
  });

  it('при размонтировании отправляет последнюю несохранённую правку', () => {
    const { result, unmount } = renderHook(() => useLessonTitleAutosave({ ...PROPS, serverTitle: null }));
    act(() => result.current.setValue('Уйду с правкой'));
    unmount();
    expect(fixture.mutate).toHaveBeenCalledTimes(1);
    expect(fixture.mutate.mock.calls[0][0]).toEqual({ title: 'Уйду с правкой' });
  });
});
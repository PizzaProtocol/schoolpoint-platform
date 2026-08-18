import { useCallback, useEffect, useRef, useState } from 'react';
import { usePatchLesson } from '../../content-studio/lessons/hooks/useLessons';

/** Дебаунс PATCH названия урока (не на каждый keystroke). */
export const TITLE_AUTOSAVE_DEBOUNCE_MS = 800;

export interface UseLessonTitleAutosaveOptions {
  topicId: number;
  lessonId: number;
  /** Актуальное название с сервера (для сравнения «не изменилось»). */
  serverTitle: string | null;
  enabled?: boolean;
}

export interface UseLessonTitleAutosaveResult {
  /** Текущее значение поля (редактируемое, с точностью до user typing). */
  value: string;
  setValue: (value: string) => void;
  /** Последнее сохранённое на сервере значение (для отмены Esc). */
  serverValue: string | null;
  /** Отменить локальные правки и вернуть значение сервера. */
  discard: () => void;
  /** PATCH в полёте. */
  saving: boolean;
  error: string | null;
  retry: () => void;
  /** Немедленно сохранить текущее значение (blur/Enter/unmount). */
  flush: () => void;
}

/**
 * Локальный debounce-автосейв названия урока:
 * - PATCH отправляет ТОЛЬКО { title } (без description/minutes/code/sortOrder);
 * - тримминг; пустое/без изменений — запрос не уходит (Draft без названия корректен);
 * - latest value wins: каждый persist снимает самую свежую отредактированную строку,
 *   устаревшие response не перезаписывают кэш (сравнение на момент применения);
 * - flush на blur/Enter/unmount, защита от setState после размонтирования.
 */
export function useLessonTitleAutosave({
  topicId,
  lessonId,
  serverTitle,
  enabled = true,
}: UseLessonTitleAutosaveOptions): UseLessonTitleAutosaveResult {
  const patchLesson = usePatchLesson(topicId, lessonId);

  const [value, setValueState] = useState(serverTitle ?? '');
  const [error, setErrorState] = useState<string | null>(null);
  const [serverValue, setServerValue] = useState<string | null>(serverTitle);

  const serverTitleRef = useRef(serverTitle);
  const latestTrimmedRef = useRef(serverTitle?.trim() ?? '');
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const patchLessonRef = useRef(patchLesson);
  const lessonIdRef = useRef(lessonId);
  useEffect(() => {
    patchLessonRef.current = patchLesson;
  }, [patchLesson]);

  // ── Lesson identity change detection ─────────────────────────────────────
  // Reset title state when navigating between lessons so stale edits from
  // the previous lesson never leak into the new one. Pending title changes
  // are flushed (fire-and-forget) before the reset.
  useEffect(() => {
    const prev = lessonIdRef.current;
    lessonIdRef.current = lessonId;
    if (prev !== lessonId) {
      // Flush pending title change for the old lesson (fire-and-forget).
      const trimmed = latestTrimmedRef.current;
      if (trimmed && trimmed !== serverTitleRef.current) {
        patchLessonRef.current.mutate({ title: trimmed });
      }
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      dirtyRef.current = false;
      serverTitleRef.current = serverTitle;
      latestTrimmedRef.current = serverTitle?.trim() ?? '';
      setValueState(serverTitle ?? '');
      setServerValue(serverTitle);
      setErrorState(null);
    }
  }, [lessonId, serverTitle]);

  // Синхронизация с внешним серверным значением (перезагрузка урока после
  // публикации/инвалидации): применяем, только если пользователь не правил.
  useEffect(() => {
    serverTitleRef.current = serverTitle;
    setServerValue(serverTitle);
    if (!dirtyRef.current && value !== (serverTitle ?? '')) {
      setValueState(serverTitle ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverTitle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const persist = useCallback((): void => {
    if (!enabled || !mountedRef.current) return;
    const trimmed = latestTrimmedRef.current;
    if (!trimmed || trimmed === serverTitleRef.current) return;
    // Capture the lesson identity before the async PATCH.
    const capturedLessonId = lessonIdRef.current;
    const sentValue = trimmed;
    patchLessonRef.current.mutate(
      { title: sentValue },
      {
        onSuccess: () => {
          // Lesson identity guard: discard result if user navigated away.
          if (lessonIdRef.current !== capturedLessonId) return;
          // Применяем только если запрос всё ещё актуален (latest value wins):
          // устаревший success не перезаписывает более свежую правку.
          if (latestTrimmedRef.current === sentValue) {
            serverTitleRef.current = sentValue;
            setServerValue(sentValue);
            dirtyRef.current = false;
          }
        },
        onError: (err) => {
          if (mountedRef.current && lessonIdRef.current === capturedLessonId) {
            setErrorState(err instanceof Error ? err.message : 'Не удалось сохранить название урока');
          }
        },
      },
    );
  }, [enabled, patchLesson]);

  const schedule = useCallback(
    (delay: number): void => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        persist();
      }, delay);
    },
    [persist],
  );

  const setValue = useCallback(
    (next: string): void => {
      setValueState(next);
      dirtyRef.current = true;
      latestTrimmedRef.current = next.trim();
      setErrorState(null);
      schedule(TITLE_AUTOSAVE_DEBOUNCE_MS);
    },
    [schedule],
  );

  const discard = useCallback((): void => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    dirtyRef.current = false;
    latestTrimmedRef.current = serverTitleRef.current?.trim() ?? '';
    setValueState(serverTitleRef.current ?? '');
    setServerValue(serverTitleRef.current);
    setErrorState(null);
  }, []);

  const flush = useCallback((): void => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    persist();
  }, [persist]);

  const retry = useCallback((): void => {
    setErrorState(null);
    schedule(0);
  }, [schedule]);

  // Отправка последней правки при уходе с редактора (без state-обновлений).
  // Эффект зависит только от enabled: identity mutation'а (pending → saved)
  // не должна сбрасывать таймер и дублировать запросы.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const trimmed = latestTrimmedRef.current;
      if (enabled && trimmed && trimmed !== serverTitleRef.current) {
        patchLessonRef.current.mutate({ title: trimmed });
      }
    };
  }, [enabled]);

  return {
    value,
    setValue,
    serverValue,
    discard,
    saving: patchLesson.isPending,
    error,
    retry,
    flush,
  };
}
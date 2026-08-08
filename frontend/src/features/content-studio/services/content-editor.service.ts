import { useCallback } from 'react';
import { useAcademicContext, useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useCreateWorkingDraft } from '../hooks/useCreateWorkingDraft';

/**
 * Целевой объект редактора контента.
 * <p>
 * Идентификация по {@code code} (стабильный идентификатор версии ADR-014),
 * а не по id: при создании рабочего черновика id пересоздаются, код сохраняется.
 */
export interface EditorTarget {
  kind: 'topic' | 'lesson' | 'activity';
  entityId: number;
  code: string;
}

/**
 * Сервис навигации в редакторы контента Content Studio.
 * <p>
 * Единственное место, которое знает о внутреннем механизме рабочего черновика
 * (ADR-014 Copy-on-Write) и переключении академического контекста. UI вызывает
 * только {@link openEditor} и не знает о черновике.
 */
export interface ContentEditorService {
  /** Идёт ли сейчас подготовка контекста (создание черновика/переключение). */
  isPreparing: boolean;
  /**
   * Открывает редактор сущности.
   * <p>
   * Если контекст read-only (опубликованная программа), сервис самостоятельно
   * создаёт рабочий черновик и переключает академический контекст (навигация),
   * после чего список контента перезагружается в редактируемом контексте.
   *
   * @returns true — контекст уже редактируемый, редактор можно открывать
   *          немедленно; false — контекст был пересоздан (черновик создан),
   *          редактор открывать не нужно, список перезагружается в новом контексте.
   */
  openEditor: (target: EditorTarget) => Promise<boolean>;
  /** Начинает редактирование опубликованной программы (создание рабочего контекста). */
  startEditingProgram: (programId: number) => Promise<void>;
}

export function useContentEditorService(): ContentEditorService {
  const ctx = useAcademicContext();
  const readOnly = useIsAcademicContextReadOnly();
  const createDraft = useCreateWorkingDraft();

  const prepareEditor = useCallback(async (): Promise<boolean> => {
    if (readOnly && ctx.programId != null) {
      await createDraft.mutateAsync(ctx.programId);
      return false;
    }
    return true;
  }, [readOnly, ctx.programId, createDraft]);

  const openEditor = useCallback(
    async (target: EditorTarget): Promise<boolean> => {
      // target — идентификатор для открытия редактора (резолв по коду после
      // переключения контекста, ADR-014). Сейчас редактор открывается в текущем
      // контексте, поэтому навигация выполняется на уровне страницы.
      void target;
      return prepareEditor();
    },
    [prepareEditor],
  );

  const startEditingProgram = useCallback(
    async (programId: number): Promise<void> => {
      await createDraft.mutateAsync(programId);
    },
    [createDraft],
  );

  return {
    isPreparing: createDraft.isPending,
    openEditor,
    startEditingProgram,
  };
}
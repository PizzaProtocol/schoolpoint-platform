import { useMemo } from 'react';

/**
 * Жизненный цикл программы (ADR-014, Copy-on-Write):
 * DRAFT — полное редактирование, PUBLISHED — read-only + рабочий черновик,
 * ARCHIVED — только просмотр.
 */
export type ProgramEditStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface ProgramEditState {
  status: ProgramEditStatus;
  /** Полный read-only: структура и метаданные заблокированы */
  readOnly: boolean;
  /** Метаданные (title/code/description/goals) можно изменять */
  canEditMetadata: boolean;
  /** Структуру (классы, предметы, темы, уроки) можно изменять */
  canEditStructure: boolean;
  canPublish: boolean;
  canCreateDraft: boolean;
  canArchive: boolean;
  canDelete: boolean;
  canRestore: boolean;
}

export function getProgramEditState(status: ProgramEditStatus): ProgramEditState {
  switch (status) {
    case 'PUBLISHED':
      return {
        status,
        readOnly: true,
        canEditMetadata: true,
        canEditStructure: false,
        canPublish: false,
        canCreateDraft: true,
        canArchive: true,
        canDelete: false,
        canRestore: false,
      };
    case 'ARCHIVED':
      return {
        status,
        readOnly: true,
        canEditMetadata: false,
        canEditStructure: false,
        canPublish: false,
        canCreateDraft: false,
        canArchive: false,
        canDelete: true,
        canRestore: true,
      };
    case 'DRAFT':
      return {
        status,
        readOnly: false,
        canEditMetadata: true,
        canEditStructure: true,
        canPublish: true,
        canCreateDraft: false,
        canArchive: true,
        canDelete: true,
        canRestore: false,
      };
  }
}

/**
 * Единственный источник истины о допустимых действиях над программой (ADR-014).
 * Используется всеми редакторами (админ-воркспейс и Content Studio).
 */
export function useProgramEditState(status?: ProgramEditStatus | null): ProgramEditState {
  return useMemo(
    () => getProgramEditState(status ?? 'DRAFT'),
    [status],
  );
}

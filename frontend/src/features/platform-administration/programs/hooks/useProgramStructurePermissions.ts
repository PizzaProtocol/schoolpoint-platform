import { useMemo } from 'react';
import type { Program, ProgramStatus } from '../types/Program';

export interface ProgramStructurePermissions {
  isReadOnly: boolean;
  canEditStructure: boolean;
  canPublish: boolean;
  canCreateDraft: boolean;
  canDelete: boolean;
  canReorder: boolean;
  canCreateGrade: boolean;
  canCreateSubject: boolean;
}

const READ_ONLY_PERMISSIONS: ProgramStructurePermissions = {
  isReadOnly: true,
  canEditStructure: false,
  canPublish: false,
  canCreateDraft: false,
  canDelete: false,
  canReorder: false,
  canCreateGrade: false,
  canCreateSubject: false,
};

const FULL_EDIT_PERMISSIONS: ProgramStructurePermissions = {
  isReadOnly: false,
  canEditStructure: true,
  canPublish: true,
  canCreateDraft: false,
  canDelete: true,
  canReorder: true,
  canCreateGrade: true,
  canCreateSubject: true,
};

function permissionsForStatus(status: ProgramStatus): ProgramStructurePermissions {
  switch (status) {
    case 'DRAFT':
      return FULL_EDIT_PERMISSIONS;
    case 'PUBLISHED':
      return {
        ...READ_ONLY_PERMISSIONS,
        canCreateDraft: true,
      };
    case 'ARCHIVED':
      return READ_ONLY_PERMISSIONS;
  }
}

/**
 * Единственный источник истины о допустимых структурных действиях над программой
 * (ADR-014, Copy-on-Write). Все значения вычисляются исключительно из Program.status:
 * DRAFT — полное редактирование, PUBLISHED — read-only + создание рабочего черновика,
 * ARCHIVED — только просмотр.
 */
export function useProgramStructurePermissions(program?: Program | null): ProgramStructurePermissions {
  return useMemo(
    () => (program ? permissionsForStatus(program.status) : READ_ONLY_PERMISSIONS),
    [program],
  );
}

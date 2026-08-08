import { useMemo } from 'react';
import { getProgramEditState, type ProgramEditState } from '../../../../shared/context/academic/useProgramEditState';
import type { Program } from '../types/Program';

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

function toStructurePermissions(state: ProgramEditState): ProgramStructurePermissions {
  return {
    isReadOnly: state.readOnly,
    canEditStructure: state.canEditStructure,
    canPublish: state.canPublish,
    canCreateDraft: state.canCreateDraft,
    canDelete: state.canDelete,
    canReorder: state.canEditStructure,
    canCreateGrade: state.canEditStructure,
    canCreateSubject: state.canEditStructure,
  };
}

/**
 * Единственный источник истины о допустимых структурных действиях над программой
 * (ADR-014, Copy-on-Write). Все значения вычисляются из Program.status через
 * канонический getProgramEditState: DRAFT — полное редактирование,
 * PUBLISHED — read-only + создание рабочего черновика, ARCHIVED — только просмотр.
 */
export function useProgramStructurePermissions(program?: Program | null): ProgramStructurePermissions {
  return useMemo(
    () => (program ? toStructurePermissions(getProgramEditState(program.status)) : READ_ONLY_PERMISSIONS),
    [program],
  );
}

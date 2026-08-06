import type { QueryClient } from '@tanstack/react-query';
import { programKeys } from './programKeys';
import { queryKeys } from '../../../../shared/api/query/queryKeys';
import type { ProgramStructure } from '../types/Program';

/**
 * Единая точка обновления React Query cache структуры программы.
 *
 * Все структурные мутации (добавление/удаление класса, добавление/удаление
 * предмета, перестановки, копирование, генерация) обязаны использовать эти
 * helper'ы вместо самостоятельных setQueryData/invalidateQueries. Это
 * гарантирует, что после успешной мутации UI перерисовывается сразу, без F5.
 */

export function structureQueryKey(programId: number) {
  return programKeys.structure(programId);
}

/** Замена кэша целиком — когда backend вернул полную актуальную структуру. */
export function setProgramStructureCache(
  queryClient: QueryClient,
  programId: number,
  structure: ProgramStructure,
) {
  queryClient.setQueryData<ProgramStructure>(structureQueryKey(programId), structure);
}

/**
 * Функциональное обновление кэша — когда backend вернул только сущность
 * (или 204). Позволяет обновить UI без дополнительного GET-запроса.
 * No-op, если кэш ещё не загружен.
 */
export function updateProgramStructureCache(
  queryClient: QueryClient,
  programId: number,
  updater: (current: ProgramStructure) => ProgramStructure,
) {
  const key = structureQueryKey(programId);
  const current = queryClient.getQueryData<ProgramStructure>(key);
  if (!current) return;
  queryClient.setQueryData<ProgramStructure>(key, updater(current));
}

/** Принудительный refetch — когда ответ мутации не содержит структуру. */
export function invalidateProgramStructureCache(queryClient: QueryClient, programId: number) {
  return queryClient.invalidateQueries({ queryKey: structureQueryKey(programId) });
}

/** Инвалидация связанных query-ключей (списки, контекст, счётчики). */
export function invalidateProgramStructureRelated(queryClient: QueryClient, programId: number) {
  queryClient.invalidateQueries({ queryKey: programKeys.subjects(programId) });
  queryClient.invalidateQueries({ queryKey: programKeys.grades(programId) });
  queryClient.invalidateQueries({ queryKey: programKeys.lists() });
  queryClient.invalidateQueries({ queryKey: queryKeys.context.contextSubjects(programId) });
  queryClient.invalidateQueries({ queryKey: ['context', 'subjectsByGrade', programId] });
  queryClient.invalidateQueries({ queryKey: queryKeys.context.contextGradesByProgram(programId) });
}

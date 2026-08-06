import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { programsApi } from '../api/programs.api';
import {
  structureQueryKey,
  setProgramStructureCache,
  updateProgramStructureCache,
  invalidateProgramStructureCache,
  invalidateProgramStructureRelated,
} from './structureCache';
import type { GenerateStructureRequest, CopySubjectsRequest, ProgramStructure, ProgramGradeStructure, ProgramGradeSubject } from '../types/Program';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export function useProgramStructure(programId: number | null) {
  return useQuery({
    queryKey: programId != null ? structureQueryKey(programId) : [],
    queryFn: () => programsApi.getStructure(programId!),
    enabled: programId != null,
  });
}

export function useAddProgramGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, gradeLevelId }: { programId: number; gradeLevelId: number }) =>
      programsApi.addGrade(programId, gradeLevelId),
    onSuccess: (data, { programId }) => {
      setProgramStructureCache(queryClient, programId, data);
      invalidateProgramStructureRelated(queryClient, programId);
    },
  });
}

export function useDeleteProgramGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, programGradeId }: { programId: number; programGradeId: number }) =>
      programsApi.deleteGrade(programId, programGradeId),
    onSuccess: (_data, { programId, programGradeId }) => {
      updateProgramStructureCache(queryClient, programId, (current) => ({
        ...current,
        grades: current.grades.filter((g) => g.programGradeId !== programGradeId),
      }));
      invalidateProgramStructureRelated(queryClient, programId);
    },
  });
}

export function useAddGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      { programId, gradeLevelId, subjectId }: { programId: number; gradeLevelId: number; subjectId: number },
    ) => programsApi.addSubjectToGrade(programId, gradeLevelId, subjectId),
    onSuccess: (data, { programId }) => {
      setProgramStructureCache(queryClient, programId, data);
      invalidateProgramStructureRelated(queryClient, programId);
    },
  });
}

export function useRemoveGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      { programId, gradeLevelId, subjectId }: { programId: number; gradeLevelId: number; subjectId: number },
    ) => programsApi.removeSubjectFromGrade(programId, gradeLevelId, subjectId),
    onSuccess: (_data, { programId, gradeLevelId, subjectId }) => {
      updateProgramStructureCache(queryClient, programId, (current) => ({
        ...current,
        grades: current.grades.map((g) =>
          g.gradeLevelId === gradeLevelId
            ? { ...g, subjects: g.subjects.filter((s) => s.subjectId !== subjectId) }
            : g,
        ),
      }));
      invalidateProgramStructureRelated(queryClient, programId);
    },
  });
}

export function useReorderGradeSubjects() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      { programId, gradeLevelId, data }: { programId: number; gradeLevelId: number; data: ReorderRequest },
    ) => programsApi.reorderGradeSubjects(programId, gradeLevelId, data),
    onMutate: async ({ programId, gradeLevelId, data }) => {
      await queryClient.cancelQueries({ queryKey: structureQueryKey(programId) });
      const previous = queryClient.getQueryData<ProgramStructure>(structureQueryKey(programId));

      if (previous) {
        const updated: ProgramStructure = {
          ...previous,
          grades: previous.grades.map((g) => {
            if (g.gradeLevelId !== gradeLevelId) return g;
            const reordered: ProgramGradeSubject[] = data.items
              .map((item) => g.subjects.find((s: ProgramGradeSubject) => s.id === item.id))
              .filter((s): s is ProgramGradeSubject => s != null);
            return { ...g, subjects: reordered };
          }),
        };
        setProgramStructureCache(queryClient, programId, updated);
      }

      return { previous };
    },
    onError: (_err, { programId }, context) => {
      if (context?.previous) {
        setProgramStructureCache(queryClient, programId, context.previous);
      }
    },
  });
}

export function useReorderGrades() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      { programId, data }: { programId: number; data: ReorderRequest },
    ) => programsApi.reorderGrades(programId, data),
    onMutate: async ({ programId, data }) => {
      await queryClient.cancelQueries({ queryKey: structureQueryKey(programId) });
      const previous = queryClient.getQueryData<ProgramStructure>(structureQueryKey(programId));

      if (previous) {
        const updated: ProgramStructure = {
          ...previous,
          grades: data.items
            .map((item) => previous.grades.find((g) => g.programGradeId === item.id))
            .filter((g): g is ProgramGradeStructure => g != null),
        };
        setProgramStructureCache(queryClient, programId, updated);
      }

      return { previous };
    },
    onSuccess: (data, { programId }) => {
      setProgramStructureCache(queryClient, programId, data);
    },
    onError: (_err, { programId }, context) => {
      if (context?.previous) {
        setProgramStructureCache(queryClient, programId, context.previous);
      }
    },
  });
}

export function useGenerateStructure() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, data }: { programId: number; data: GenerateStructureRequest }) =>
      programsApi.generateStructure(programId, data),
    onSuccess: (_data, { programId }) => {
      invalidateProgramStructureCache(queryClient, programId);
      invalidateProgramStructureRelated(queryClient, programId);
    },
  });
}

export function useCopyGradeSubjects() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, data }: { programId: number; data: CopySubjectsRequest }) =>
      programsApi.copySubjects(programId, data),
    onSuccess: (_data, { programId }) => {
      invalidateProgramStructureCache(queryClient, programId);
      invalidateProgramStructureRelated(queryClient, programId);
    },
  });
}

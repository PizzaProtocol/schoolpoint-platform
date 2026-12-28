import { useQuery, useQueryClient, useMutation, keepPreviousData } from '@tanstack/react-query';
import { pdfExerciseDocumentApi, type PdfExerciseDocumentDto } from '../api/pdfExerciseDocument.api';

export const pdfDocumentKeys = {
  all: ['pdf-exercise-documents'] as const,
  list: (exerciseId: number) => [...pdfDocumentKeys.all, exerciseId] as const,
  detail: (exerciseId: number, documentId: string) => [...pdfDocumentKeys.all, exerciseId, documentId] as const,
};

export function usePdfExerciseDocuments(exerciseId: number | null) {
  return useQuery({
    queryKey: exerciseId != null ? pdfDocumentKeys.list(exerciseId) : ['pdf-exercise-documents', 'disabled'],
    queryFn: () => pdfExerciseDocumentApi.listDocuments(exerciseId!),
    enabled: exerciseId != null,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: Infinity,
  });
}

export function usePdfExerciseDocument(exerciseId: number | null, documentId: string | null) {
  return useQuery({
    queryKey: documentId != null && exerciseId != null ? pdfDocumentKeys.detail(exerciseId, documentId) : ['pdf-exercise-document', 'disabled'],
    queryFn: () => pdfExerciseDocumentApi.getDocument(exerciseId!, documentId!),
    enabled: exerciseId != null && documentId != null,
  });
}

export function useCreatePdfExerciseDocument(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { file: File; pageCount: number; sourcePageIndices: number[] | null }) =>
      pdfExerciseDocumentApi.createDocument(exerciseId, payload.file, payload.pageCount, payload.sourcePageIndices),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
    },
  });
}

export function useReplacePdfFields(exerciseId: number, documentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      fields,
      expectedVersion,
    }: {
      fields: Parameters<typeof pdfExerciseDocumentApi.replaceFields>[2];
      expectedVersion?: number | null;
    }) =>
      pdfExerciseDocumentApi.replaceFields(
        exerciseId,
        documentId,
        fields,
        expectedVersion,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, documentId) });
    },
  });
}

export function useUpdatePdfDocumentTitle(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ documentId, title }: { documentId: string; title: string }) =>
      pdfExerciseDocumentApi.updateTitle(exerciseId, documentId, title),
    onSuccess: (updated) => {
      queryClient.setQueryData<PdfExerciseDocumentDto[]>(
        pdfDocumentKeys.list(exerciseId),
        (old) => (old ? old.map((d) => (d.id === updated.id ? updated : d)) : old),
      );
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, updated.id) });
    },
  });
}

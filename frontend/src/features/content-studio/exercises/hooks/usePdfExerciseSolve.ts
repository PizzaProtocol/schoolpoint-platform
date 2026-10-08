import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  pdfExerciseDocumentApi,
  type StudentPdfExerciseDocumentDto,
  type PdfExerciseAnswerResult,
} from '../api/pdfExerciseDocument.api';
import type { PdfExerciseField } from '../../../pdf-form/model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { dtoFieldTypeToFormType } from '../../../pdf-form/model/pdfFieldDisplay';
import { normalizeTrueFalse } from '../../../pdf-form/model/trueFalse';
import type { FillValuesMap } from '../../../pdf-form/model/fillTypes';

export const studentSolveKeys = {
  all: ['pdf-exercise-solve'] as const,
  documents: (exerciseId: number) => [...studentSolveKeys.all, exerciseId] as const,
};

/** Student-safe field → authoring-shape field for reuse of PdfViewer/ImageViewer FILL rendering. */
export function mapStudentFieldToFormField(
  f: StudentPdfExerciseDocumentDto['fields'][number],
): PdfExerciseField {
  const type = dtoFieldTypeToFormType(f.fieldType);
  return {
    id: f.id,
    name: f.name,
    type,
    pageIndex: f.pageIndex,
    rect: { x: f.x, y: f.y, width: f.width, height: f.height },
    value: type === 'CHECKBOX' ? false : '',
    required: f.required,
    readOnly: f.readOnly,
    fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: f.textColor ?? '#000000',
  };
}

export function mapStudentDocumentToFormFields(doc: StudentPdfExerciseDocumentDto): PdfExerciseField[] {
  return [...doc.fields].sort((a, b) => a.sortOrder - b.sortOrder).map(mapStudentFieldToFormField);
}

/**
 * Build submit payload with EXACT keys of gradable (non-readOnly) fields.
 * TEXT → string, CHECKBOX → boolean, TRUE_FALSE → 'T' | 'F' | '' (empty =
 * unanswered; the backend normalizes, legacy booleans keep working).
 * Read-only fields are excluded.
 */
export function buildSubmitAnswers(
  doc: StudentPdfExerciseDocumentDto,
  values: FillValuesMap,
): Record<string, string | boolean> {
  const answers: Record<string, string | boolean> = {};
  for (const f of doc.fields) {
    if (f.readOnly) continue;
    const v = values[f.id];
    if (f.fieldType === 'CHECKBOX') {
      answers[f.id] = v === true;
    } else if (f.fieldType === 'TRUE_FALSE') {
      answers[f.id] = normalizeTrueFalse(v) ?? '';
    } else {
      answers[f.id] = typeof v === 'string' ? v : '';
    }
  }
  return answers;
}

export function useStudentPdfDocuments(exerciseId: number | null) {
  return useQuery({
    queryKey: exerciseId != null ? studentSolveKeys.documents(exerciseId) : ['pdf-exercise-solve', 'disabled'],
    queryFn: () => pdfExerciseDocumentApi.listStudentDocuments(exerciseId!),
    enabled: exerciseId != null,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: 60_000,
  });
}

export function useSubmitPdfAnswers(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ documentId, answers }: { documentId: string; answers: Record<string, string | boolean> }) =>
      pdfExerciseDocumentApi.submitAnswers(exerciseId, documentId, answers),
    onSuccess: (result: PdfExerciseAnswerResult) => {
      queryClient.invalidateQueries({ queryKey: studentSolveKeys.documents(exerciseId) });
      void result;
    },
  });
}

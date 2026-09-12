import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSetSavedContext, useAcademicContextStore } from '@/shared/context/academic';
import { AcademicContextStorage } from '@/shared/context/academic/AcademicContextStorage';
import { apiClient } from '@/shared/api/client/ApiClient';
import { API_ENDPOINTS } from '@/shared/api/endpoints';
import { ConflictError } from '@/shared/api/errors/ConflictError';
import { queryKeys } from '@/shared/api/query/queryKeys';
import { useNotifier } from '@/app/providers/NotifierProvider';
import { useTranslation } from '@/shared/i18n/useTranslation';
import type { AcademicContext } from '@/shared/context/academic/academic-context.types';

interface CreatedDraft {
  id: number;
  title: string;
  educationSystemId: number;
}

const DRAFT_SWITCH_QUERY_PREFIXES = [
  queryKeys.context.contextPrograms,
  ['content', 'programs'] as const,
  ['content', 'programGradeSubjectId'] as const,
  ['content', 'topics'] as const,
  ['content', 'lessons'] as const,
  ['content', 'activities'] as const,
];

/**
 * Создание рабочего черновика (ADR-014 Copy-on-Write) из опубликованной программы.
 * <p>
 * После успешного создания:
 * 1. рабочий контекст заменяется на новый Draft (programId → draft.id);
 * 2. контекст сохраняется в localStorage и Preferences (через AcademicContextProvider);
 * 3. инвалидируются кэши: contextPrograms, structure, topics, lessons, activities —
 *    дерево автоматически перезагружается для нового Draft.
 */
export function useCreateWorkingDraft() {
  const queryClient = useQueryClient();
  const setSavedContext = useSetSavedContext();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (programId: number) => {
      try {
        return await apiClient.post<CreatedDraft>(API_ENDPOINTS.content.programDraft(programId));
      } catch (err: unknown) {
        if (ConflictError.isInstance(err) && err.existingDraftId) {
          const existingDraft = await apiClient.get<CreatedDraft>(
            `${API_ENDPOINTS.content.programs}/${err.existingDraftId}`,
          );
          return existingDraft;
        }
        throw err;
      }
    },
    onSuccess: (draft) => {
      const current = useAcademicContextStore.getState().savedContext;
      const next: AcademicContext = {
        ...current,
        educationSystemId: draft.educationSystemId,
        programId: draft.id,
        programName: draft.title,
        programStatus: 'DRAFT',
      };

      setSavedContext(next);
      AcademicContextStorage.save(next);

      for (const prefix of DRAFT_SWITCH_QUERY_PREFIXES) {
        queryClient.invalidateQueries({ queryKey: [...prefix] });
      }

      notifySuccess(t('context.draftCreated'));
    },
  });
}

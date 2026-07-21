import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionVersionsApi } from '../api/questionVersions.api';
import { useNotifier } from '../../../app/providers/NotifierProvider';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { UUID, UpdateQuestionVersionRequest } from '../types/question';

const ALL_VERSIONS_KEY = (id: UUID | null) => ['questions', 'versions', id] as const;

function extractMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'response' in error) {
    const d = (error as { response?: { data?: Record<string, unknown> } }).response?.data;
    if (d) {
      if (typeof d.message === 'string') return d.message;
      if (typeof d.detail === 'string') return d.detail;
    }
  }
  if (error instanceof Error) return error.message;
  return 'Произошла ошибка. Попробуйте позже.';
}

export function useQuestionVersions(questionId: UUID | null) {
  return useQuery({
    queryKey: ALL_VERSIONS_KEY(questionId),
    queryFn: () => questionVersionsApi.list(questionId!),
    enabled: Boolean(questionId),
  });
}

export function useCreateDraft() {
  const qc = useQueryClient();
  const { notifySuccess, notifyError } = useNotifier();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: (questionId: UUID) => questionVersionsApi.createDraft(questionId),
    onSuccess: (_data, questionId) => {
      qc.invalidateQueries({ queryKey: ['questions', 'list'] });
      qc.invalidateQueries({ queryKey: ['questions', 'details', questionId] });
      qc.invalidateQueries({ queryKey: ALL_VERSIONS_KEY(questionId) });
      notifySuccess(t('questions.createVersionSuccess'));
    },
    onError: (error) => notifyError(extractMessage(error)),
  });
}

export function useUpdateDraft() {
  const qc = useQueryClient();
  const { notifySuccess, notifyError } = useNotifier();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: ({
      questionId, versionId, data,
    }: {
      questionId: UUID; versionId: UUID; data: UpdateQuestionVersionRequest;
    }) => questionVersionsApi.update(questionId, versionId, data),
    onSuccess: (_, { questionId }) => {
      qc.invalidateQueries({ queryKey: ['questions', 'list'] });
      qc.invalidateQueries({ queryKey: ['questions', 'details', questionId] });
      notifySuccess(t('questions.updateSuccess'));
    },
    onError: (error) => notifyError(extractMessage(error)),
  });
}

export function usePublishVersion() {
  const qc = useQueryClient();
  const { notifySuccess, notifyError } = useNotifier();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: ({ questionId, versionId }: { questionId: UUID; versionId: UUID }) =>
      questionVersionsApi.publish(questionId, versionId),
    onSuccess: (_, { questionId }) => {
      qc.invalidateQueries({ queryKey: ['questions', 'list'] });
      qc.invalidateQueries({ queryKey: ['questions', 'details', questionId] });
      qc.invalidateQueries({ queryKey: ALL_VERSIONS_KEY(questionId) });
      notifySuccess(t('questions.published'));
    },
    onError: (error) => notifyError(extractMessage(error)),
  });
}

export function useArchiveVersion() {
  const qc = useQueryClient();
  const { notifySuccess, notifyError } = useNotifier();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: ({ questionId, versionId }: { questionId: UUID; versionId: UUID }) =>
      questionVersionsApi.archive(questionId, versionId),
    onSuccess: (_, { questionId }) => {
      qc.invalidateQueries({ queryKey: ['questions', 'list'] });
      qc.invalidateQueries({ queryKey: ['questions', 'details', questionId] });
      qc.invalidateQueries({ queryKey: ALL_VERSIONS_KEY(questionId) });
      notifySuccess(t('questions.archived'));
    },
    onError: (error) => notifyError(extractMessage(error)),
  });
}

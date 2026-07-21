import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { classLetterApi } from '../api/classLetterApi';
import { QUERY_KEYS } from '../../../../shared/api/queryKeys';
import { useNotifier } from '../../../../app/providers/NotifierProvider';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { CreateClassLetterRequest, UpdateClassLetterRequest } from '../types/classReference';

export function useClassLetters(active?: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEYS.classLetters, { active }],
    queryFn: () => classLetterApi.getAll(active),
  });
}

export function useCreateClassLetter() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (data: CreateClassLetterRequest) => classLetterApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classLetters });
      notifySuccess(t('classReference.createSuccess'));
    },
  });
}

export function useUpdateClassLetter() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateClassLetterRequest }) => classLetterApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classLetters });
      notifySuccess(t('classReference.updateSuccess'));
    },
  });
}

export function useActivateClassLetter() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (id: number) => classLetterApi.activate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classLetters });
      notifySuccess(t('classReference.activateSuccess'));
    },
  });
}

export function useDeactivateClassLetter() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (id: number) => classLetterApi.deactivate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classLetters });
      notifySuccess(t('classReference.deactivateSuccess'));
    },
  });
}

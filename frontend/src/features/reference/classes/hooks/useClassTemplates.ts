import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { classTemplateApi } from '../api/classTemplateApi';
import { QUERY_KEYS } from '../../../../shared/api/queryKeys';
import { useNotifier } from '../../../../app/providers/NotifierProvider';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { CreateClassTemplateRequest, GenerateTemplatesRequest } from '../types/classReference';

export function useClassTemplates(active?: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEYS.classTemplates, { active }],
    queryFn: () => classTemplateApi.getAll(active),
  });
}

export function useCreateClassTemplate() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (data: CreateClassTemplateRequest) => classTemplateApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classTemplates });
      notifySuccess(t('classReference.createSuccess'));
    },
  });
}

export function useGenerateClassTemplates() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (data: GenerateTemplatesRequest) => classTemplateApi.generate(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classTemplates });
      notifySuccess(t('classReference.generateSuccess'));
    },
  });
}

export function useActivateClassTemplate() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (id: number) => classTemplateApi.activate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classTemplates });
      notifySuccess(t('classReference.activateSuccess'));
    },
  });
}

export function useDeactivateClassTemplate() {
  const qc = useQueryClient();
  const { notifySuccess } = useNotifier();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (id: number) => classTemplateApi.deactivate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.classTemplates });
      notifySuccess(t('classReference.deactivateSuccess'));
    },
  });
}

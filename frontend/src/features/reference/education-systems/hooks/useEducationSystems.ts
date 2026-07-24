import { useQuery, skipToken } from '@tanstack/react-query';
import { educationSystemService } from '../api/educationSystemService';
import { authStorageService } from '../../../../shared/services/auth';

const EDUCATION_SYSTEMS_KEY = ['education-systems'] as const;

export function useEducationSystemsList() {
  return useQuery({
    queryKey: [...EDUCATION_SYSTEMS_KEY, 'list'],
    queryFn: () => educationSystemService.list(),
    enabled: !!authStorageService.getAccessToken(),
  });
}

export function useEducationSystemDetails(id: number | null) {
  return useQuery({
    queryKey: [...EDUCATION_SYSTEMS_KEY, 'details', id],
    queryFn: id != null ? () => educationSystemService.getById(id) : skipToken,
  });
}

export function useEducationSystemByCode(code: string | null) {
  const normalizedCode = code?.trim();
  return useQuery({
    queryKey: [...EDUCATION_SYSTEMS_KEY, 'byCode', normalizedCode],
    queryFn: normalizedCode ? () => educationSystemService.getByCode(normalizedCode) : skipToken,
  });
}

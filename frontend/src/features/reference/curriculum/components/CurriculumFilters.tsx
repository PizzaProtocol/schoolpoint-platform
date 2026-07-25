import React from 'react';
import {
  FormControl,
  InputLabel,
  MenuItem,
  Select,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface CurriculumFiltersProps {
  search?: string;
  onSearchChange?: (value: string) => void;
}

export const CurriculumFilters: React.FC<CurriculumFiltersProps> = () => {
  const { t } = useTranslation();

  return null;
};

import { Box, TextField, MenuItem, InputAdornment } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import type { ProgramStatus } from '../types/Program';

interface ProgramFiltersProps {
  search: string;
  status: ProgramStatus | '';
  onSearchChange: (value: string) => void;
  onStatusChange: (value: ProgramStatus | '') => void;
}

const STATUS_OPTIONS: ProgramStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export const ProgramFilters: React.FC<ProgramFiltersProps> = ({
  search, status, onSearchChange, onStatusChange,
}) => {
  const { t } = useTranslation();

  return (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
      <TextField
        size="small"
        placeholder={t('programs.searchPlaceholder')}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        InputProps={{
          startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
        }}
        sx={{ minWidth: 280 }}
      />
      <TextField
        select
        size="small"
        label={t('programs.filterActive')}
        value={status}
        onChange={(e) => onStatusChange(e.target.value as ProgramStatus | '')}
        sx={{ minWidth: 160 }}
      >
        <MenuItem value="">{t('programs.filterAll')}</MenuItem>
        {STATUS_OPTIONS.map((s) => (
          <MenuItem key={s} value={s}>{t(`education.programs.status${s}` as TranslationKeys)}</MenuItem>
        ))}
      </TextField>
    </Box>
  );
};

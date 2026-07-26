import React from 'react';
import { Box, Chip, FormControl, InputAdornment, MenuItem, Select, TextField, Typography } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

export const ContentCenterHeader: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          {t('contentCenter.header.title' as TranslationKeys)}
        </Typography>
        <Chip label="Ctrl+K" size="small" variant="outlined" sx={{ borderRadius: 1, fontSize: '0.65rem', color: 'text.disabled', borderColor: 'divider' }} />
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField
          size="small"
          placeholder={t('contentCenter.header.searchPlaceholder' as TranslationKeys)}
          sx={{ flex: 1, minWidth: 260 }}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: 'text.secondary', fontSize: 20 }} /></InputAdornment> },
          }}
        />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select defaultValue="" displayEmpty>
            <MenuItem value="">{t('contentCenter.header.allGrades' as TranslationKeys)}</MenuItem>
            <MenuItem value="5">{t('contentCenter.header.grade' as TranslationKeys, { n: 5 })}</MenuItem>
            <MenuItem value="6">{t('contentCenter.header.grade' as TranslationKeys, { n: 6 })}</MenuItem>
            <MenuItem value="7">{t('contentCenter.header.grade' as TranslationKeys, { n: 7 })}</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select defaultValue="" displayEmpty>
            <MenuItem value="">{t('contentCenter.header.allSubjects' as TranslationKeys)}</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select defaultValue="" displayEmpty>
            <MenuItem value="">{t('contentCenter.header.allStatuses' as TranslationKeys)}</MenuItem>
            <MenuItem value="full">{t('contentCenter.header.statusFull' as TranslationKeys)}</MenuItem>
            <MenuItem value="partial">{t('contentCenter.header.statusPartial' as TranslationKeys)}</MenuItem>
            <MenuItem value="empty">{t('contentCenter.header.statusEmpty' as TranslationKeys)}</MenuItem>
          </Select>
        </FormControl>
      </Box>
    </Box>
  );
};

import React from 'react';
import { Autocomplete, TextField, Box, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const POPULAR_TIMEZONES = [
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Moscow',
  'Europe/Kiev',
  'Asia/Jerusalem',
  'Asia/Dubai',
  'Asia/Tashkent',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
];

const getGmtOffset = (tz: string): string => {
  try {
    const now = Date.now();
    const formatter = new Intl.DateTimeFormat('en', {
      timeZone: tz,
      timeZoneName: 'longOffset',
    });
    const parts = formatter.formatToParts(now);
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (offset) {
      const match = offset.match(/GMT([+-]\d{2}:\d{2})/);
      if (match) return `(GMT${match[1]})`;
    }
    return '';
  } catch {
    return '';
  }
};

const TIMEZONE_OPTIONS = POPULAR_TIMEZONES.map((tz) => ({
  value: tz,
  label: tz,
  offset: getGmtOffset(tz),
}));

interface TimezoneSelectorProps {
  value: string;
  onChange: (timezone: string) => void;
}

export const TimezoneSelector: React.FC<TimezoneSelectorProps> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const selected = TIMEZONE_OPTIONS.find((o) => o.value === value);

  return (
    <Autocomplete
      value={selected}
      onChange={(_, option) => {
        if (option) onChange(option.value);
      }}
      options={TIMEZONE_OPTIONS}
      getOptionLabel={(option) => `${option.offset} ${option.label}`}
      isOptionEqualToValue={(option, val) => option.value === val.value}
      noOptionsText={t('common.noOptions')}
      renderOption={(props, option) => {
        const { key, ...rest } = props;
        return (
          <Box component="li" key={key} {...rest} sx={{ display: 'flex', gap: 2, px: 2, py: 1 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontFamily: 'monospace', minWidth: 100 }}>
              {option.offset}
            </Typography>
            <Typography variant="body2">{option.label}</Typography>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={t('profile.preferences.timezoneTitle')}
          sx={{
            '& .MuiOutlinedInput-root': {
              borderRadius: '12px',
            },
          }}
        />
      )}
      sx={{
        maxWidth: 400,
        '& .MuiAutocomplete-paper': {
          borderRadius: '12px',
          mt: 0.5,
        },
      }}
      disableClearable
    />
  );
};

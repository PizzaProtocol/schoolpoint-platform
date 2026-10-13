import { useState, useCallback, useMemo } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import {
  Autocomplete,
  TextField,
  Box,
  Typography,
} from '@mui/material';
import {
  Close as ClearIcon,
  KeyboardArrowDown as ExpandIcon,
} from '@mui/icons-material';

export interface TopicOption {
  id: number | string;
  title: string;
  subjectName?: string;
}

interface TopicAutocompleteProps {
  topics: TopicOption[];
  selectedTopicId: number | string | null;
  onSelectTopic: (topicId: number | string | null) => void;
  disabled?: boolean;
}

/**
 * Очищает название темы от лишнего префикса "Математика · "
 */
function cleanTopicTitle(title: string): string {
  if (!title) return '';
  return title.replace(/^(математика|математика\s*1)\s*[:·•-]\s*/i, '').trim();
}

export function TopicAutocomplete({
  topics = [],
  selectedTopicId,
  onSelectTopic,
  disabled = false,
}: TopicAutocompleteProps): ReactNode {
  const selectedTopic = useMemo(() => {
    return topics.find((t) => String(t.id) === String(selectedTopicId)) ?? null;
  }, [topics, selectedTopicId]);

  const [inputValue, setInputValue] = useState('');

  const handleChange = useCallback(
    (_: SyntheticEvent<Element, Event>, newValue: TopicOption | null) => {
      onSelectTopic(newValue ? newValue.id : null);
    },
    [onSelectTopic],
  );

  return (
    <Autocomplete<TopicOption, false, false, false>
      value={selectedTopic}
      onChange={handleChange}
      inputValue={inputValue}
      onInputChange={(_, newInputValue, reason) => {
        if (reason === 'input' || reason === 'clear') {
          setInputValue(newInputValue);
        }
      }}
      options={topics}
      disabled={disabled}
      getOptionLabel={(option) => cleanTopicTitle(option.title)}
      isOptionEqualToValue={(option, value) => String(option.id) === String(value.id)}
      noOptionsText="Ничего не найдено"
      clearIcon={<ClearIcon sx={{ fontSize: 16 }} />}
      popupIcon={<ExpandIcon sx={{ fontSize: 18 }} />}
      slotProps={{
        paper: {
          sx: {
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 2,
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            mt: 0.5,
          },
        },
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={selectedTopic ? undefined : 'Выберите тему...'}
          size="small"
          sx={{
            '& .MuiOutlinedInput-root': {
              py: '2px',
              px: '8px',
              fontSize: '0.8125rem',
              fontWeight: 500,
              borderRadius: '6px',
              bgcolor: 'rgba(255, 255, 255, 0.03)',
              transition: 'all 120ms ease',
              '&:hover': {
                bgcolor: 'rgba(255, 255, 255, 0.06)',
              },
              '&.Mui-focused': {
                boxShadow: '0 0 0 2px rgba(74, 222, 128, 0.3)',
                borderColor: '#4ade80',
              },
            },
          }}
        />
      )}
      renderOption={(props, option, { selected }) => {
        const { key, ...optionProps } = props;
        return (
          <Box
            key={key}
            component="li"
            {...optionProps}
            sx={{
              py: '4px !important',
              px: '12px !important',
              minHeight: '32px !important',
              fontSize: '0.8125rem',
              fontWeight: selected ? 600 : 400,
              color: selected ? '#4ade80' : 'text.primary',
              bgcolor: selected ? 'rgba(74, 222, 128, 0.08) !important' : 'transparent',
              '&:hover': {
                bgcolor: 'rgba(255, 255, 255, 0.06) !important',
              },
              '&[aria-selected="true"]': {
                bgcolor: 'rgba(74, 222, 128, 0.12) !important',
              },
            }}
          >
            <Typography variant="body2" sx={{ fontSize: '0.8125rem', lineHeight: 1.3 }}>
              {cleanTopicTitle(option.title)}
            </Typography>
          </Box>
        );
      }}
    />
  );
}

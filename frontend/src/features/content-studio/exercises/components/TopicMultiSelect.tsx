import { useEffect, useState } from 'react';
import { Autocomplete, TextField, Chip } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../shared/api/client/ApiClient';

interface TopicOption {
  id: number;
  title: string;
  code: string;
}

interface TopicMultiSelectProps {
  value: number[];
  onChange: (topicIds: number[]) => void;
  programId?: number | null;
  subjectId?: number | null;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  label?: string;
  placeholder?: string;
  size?: 'small' | 'medium';
}

function useTopicsByProgramAndSubject(
  programId: number | null | undefined,
  subjectId: number | null | undefined,
  search: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['program-topics', programId, subjectId, search],
    queryFn: async (): Promise<TopicOption[]> => {
      if (!programId || !subjectId) return [];

      const data = await apiClient.get<{ id: number; title: string; code: string }[]>(
        `/api/v1/programs/${programId}/subjects/${subjectId}/topics`,
      );

      let filtered = data;
      if (search) {
        const searchLower = search.toLowerCase();
        filtered = data.filter(
          (t) =>
            t.title.toLowerCase().includes(searchLower) ||
            t.code?.toLowerCase().includes(searchLower),
        );
      }

      return filtered.map((t) => ({ id: t.id, title: t.title, code: t.code }));
    },
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

const SEARCH_DEBOUNCE_MS = 300;

export const TopicMultiSelect: React.FC<TopicMultiSelectProps> = ({
  value,
  onChange,
  programId = null,
  subjectId = null,
  disabled = false,
  error = false,
  helperText,
  label = 'Темы',
  placeholder = 'Выберите темы',
  size = 'small',
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useTopicsByProgramAndSubject(programId, subjectId, debouncedSearch, programId != null && subjectId != null);
  const options = query.data ?? [];

  const selectedOptions = value
    .map((id) => options.find((o) => o.id === id) ?? { id, title: `#${id}`, code: '' })
    .filter(Boolean);

  return (
    <Autocomplete<TopicOption, true, false, false>
      multiple
      value={selectedOptions as TopicOption[]}
      onChange={(_event, next) => onChange(next.map((o) => o.id))}
      inputValue={searchInput}
      onInputChange={(_event, next, reason) => {
        if (reason === 'input') setSearchInput(next);
      }}
      options={options}
      getOptionLabel={(option) => option.title}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      filterOptions={(opts) => opts}
      loading={query.isLoading}
      loadingText="Загрузка тем…"
      disabled={disabled || !programId || !subjectId}
      size={size}
      noOptionsText={
        !programId
          ? 'Сначала выберите программу'
          : !subjectId
            ? 'Сначала выберите предмет'
            : query.isError
              ? 'Ошибка загрузки'
              : 'Темы не найдены'
      }
      renderTags={(tagValue, getTagProps) =>
        tagValue.map((option, index) => {
          const { key, ...tagProps } = getTagProps({ index });
          return <Chip key={key} label={option.title} size="small" {...tagProps} />;
        })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={!programId ? 'Сначала выберите программу' : !subjectId ? 'Сначала выберите предмет' : placeholder}
          error={error}
          helperText={!programId ? 'Для выбора тем укажите программу' : !subjectId ? 'Для выбора тем укажите предмет' : helperText}
        />
      )}
      sx={{
        '& .MuiAutocomplete-paper': { borderRadius: 2, mt: 0.5 },
      }}
    />
  );
};

export default TopicMultiSelect;

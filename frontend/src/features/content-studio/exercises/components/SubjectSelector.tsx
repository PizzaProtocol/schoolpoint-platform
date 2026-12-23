import { useEffect, useMemo, useState } from 'react';
import { Autocomplete, TextField } from '@mui/material';
import type { SxProps } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

interface SubjectOption {
  id: number;
  name: string;
}

interface SubjectSelectorProps {
  value: number | null;
  onChange: (subjectId: number | null) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  size?: 'small' | 'medium';
  sx?: SxProps;
}

const SEARCH_DEBOUNCE_MS = 300;

function useSubjectSearch(search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['subjects', 'search', search],
    queryFn: async (): Promise<SubjectOption[]> => {
      const params: Record<string, string | number | boolean> = { page: 0, size: 20, sort: 'name,asc', active: true };
      if (search) params.search = search;
      const data = await apiClient.get<{ content: { id: number; name: string; active: boolean }[] }>(
        `${API_ENDPOINTS.reference.subjects}`,
        { params },
      );
      return data.content.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }));
    },
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}

function useSubjectById(id: number | null, enabled: boolean) {
  return useQuery({
    queryKey: ['subjects', 'by-id', id],
    queryFn: async (): Promise<SubjectOption | null> => {
      if (id == null) return null;
      const data = await apiClient.get<{ id: number; name: string; active: boolean }>(
        `${API_ENDPOINTS.reference.subjects}/${id}`,
      );
      return data && data.active ? { id: data.id, name: data.name } : null;
    },
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}

export const SubjectSelector: React.FC<SubjectSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Предмет',
  placeholder = 'Выберите предмет',
  size = 'small',
  sx,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useSubjectSearch(debouncedSearch, true);
  const selectedByIdQuery = useSubjectById(value, value != null);

  const options = useMemo(() => {
    const base = query.data ?? [];
    const selectedById = selectedByIdQuery.data;
    if (selectedById && !base.some((o) => o.id === selectedById.id)) {
      return [selectedById, ...base];
    }
    return base;
  }, [query.data, selectedByIdQuery.data]);

  const selectedOption = value != null ? options.find((o) => o.id === value) ?? null : null;

  return (
    <Autocomplete<SubjectOption, false, false, false>
      value={selectedOption}
      onChange={(_event, next) => {
        setSearchInput('');
        onChange(next?.id ?? null);
      }}
      inputValue={selectedOption ? selectedOption.name : focused ? searchInput : ''}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onInputChange={(_event, next, reason) => {
        if (reason === 'input') setSearchInput(next);
      }}
      options={options}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      filterOptions={(opts) => opts}
      loading={query.isLoading}
      loadingText="Загрузка предметов…"
      disabled={disabled}
      size={size}
      noOptionsText={query.isError ? 'Ошибка загрузки' : 'Предметы не найдены'}
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder={placeholder} fullWidth />
      )}
      sx={[
        { '& .MuiAutocomplete-paper': { borderRadius: 2, mt: 0.5 } },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  );
};

export default SubjectSelector;

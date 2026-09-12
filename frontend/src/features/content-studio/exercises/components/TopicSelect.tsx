import { useEffect, useState } from 'react';
import { Autocomplete, TextField } from '@mui/material';
import type { SxProps } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

interface TopicOption {
  id: number;
  title: string;
  code: string;
}

interface ProgramGradeSubjectNode {
  id: number;
  subjectId: number;
}

interface TopicSelectProps {
  value: number | null;
  onChange: (topicId: number | null) => void;
  subjectId?: number | null;
  programId?: number | null;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  label?: string;
  placeholder?: string;
  size?: 'small' | 'medium';
  sx?: SxProps;
}

const SEARCH_DEBOUNCE_MS = 300;
const PICKER_PAGE_SIZE = 50;

function useTopicsBySubject(
  subjectId: number | null | undefined,
  programId: number | null | undefined,
  search: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['topics', 'bySubject', programId, subjectId, search],
    queryFn: async (): Promise<TopicOption[]> => {
      if (!subjectId) return [];

      const pgsParams: Record<string, string | number> = { subjectId, page: 0, size: 10 };
      if (programId) pgsParams.programId = programId;

      const pgsResponse = await apiClient.get<{ content: ProgramGradeSubjectNode[] }>(
        `/api/v1/program-grade-subjects`,
        { params: pgsParams },
      );

      const pgsIds = pgsResponse.content.map((n) => n.id);
      if (pgsIds.length === 0) return [];

      const allTopics: TopicOption[] = [];
      for (const pgsId of pgsIds.slice(0, 3)) {
        const params: Record<string, string | number> = {
          page: 0,
          size: PICKER_PAGE_SIZE,
          sort: 'sortOrder,asc',
          status: 'PUBLISHED',
        };
        if (search) params.search = search;

        const topicsPage = await apiClient.get<{ content: { id: number; title: string; code: string }[] }>(
          API_ENDPOINTS.content.programGradeSubjectTopics(pgsId),
          { params },
        );
        allTopics.push(...topicsPage.content.map((t) => ({ id: t.id, title: t.title, code: t.code })));
      }

      const seen = new Set<number>();
      return allTopics.filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });
    },
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export const TopicSelect: React.FC<TopicSelectProps> = ({
  value,
  onChange,
  subjectId = null,
  programId = null,
  disabled = false,
  error = false,
  helperText,
  label = 'Тема',
  placeholder = 'Выберите тему',
  size = 'small',
  sx,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useTopicsBySubject(subjectId, programId, debouncedSearch, subjectId != null);
  const options = query.data ?? [];

  const selectedOption = value != null
    ? options.find((o) => o.id === value) ?? { id: value, title: `#${value}`, code: '' }
    : null;

  return (
    <Autocomplete<TopicOption, false, false, false>
      value={selectedOption}
      onChange={(_event, next) => onChange(next?.id ?? null)}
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
      disabled={disabled || !subjectId}
      size={size}
      noOptionsText={
        !subjectId
          ? 'Сначала выберите предмет'
          : query.isError
            ? 'Ошибка загрузки'
            : debouncedSearch
              ? 'Темы не найдены'
              : 'Темы не найдены'
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={!subjectId ? 'Сначала выберите предмет' : placeholder}
          error={error}
          helperText={!subjectId ? 'Для выбора тем укажите предмет' : helperText}
        />
      )}
      sx={[
        { '& .MuiAutocomplete-paper': { borderRadius: 2, mt: 0.5 } },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  );
};

export default TopicSelect;

import { Autocomplete, TextField, Chip } from '@mui/material';
import type { SxProps } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

interface ProgramGradeOption {
  id: number;
  gradeLevelName: string;
}

interface GradeMultiSelectProps {
  value: number[];
  onChange: (programGradeIds: number[]) => void;
  programId?: number | null;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  size?: 'small' | 'medium';
  sx?: SxProps;
}

function useProgramGrades(programId: number | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['program-grades', programId],
    queryFn: async (): Promise<ProgramGradeOption[]> => {
      if (!programId) return [];
      const data = await apiClient.get<{ id: number; gradeLevel: { id: number; name: string } }[]>(
        API_ENDPOINTS.content.programGrades(programId),
      );
      return data.map((pg) => ({ id: pg.id, gradeLevelName: pg.gradeLevel.name }));
    },
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}

export const GradeMultiSelect: React.FC<GradeMultiSelectProps> = ({
  value,
  onChange,
  programId = null,
  disabled = false,
  label = 'Классы',
  placeholder = 'Выберите классы',
  size = 'small',
  sx,
}) => {
  const query = useProgramGrades(programId, programId != null);
  const options = query.data ?? [];

  const selectedOptions = value
    .map((id) => options.find((o) => o.id === id))
    .filter((o): o is ProgramGradeOption => o != null);

  return (
    <Autocomplete<ProgramGradeOption, true, false, false>
      multiple
      value={selectedOptions}
      onChange={(_event, next) => onChange(next.map((o) => o.id))}
      options={options}
      getOptionLabel={(option) => option.gradeLevelName}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      filterOptions={(opts) => opts}
      loading={query.isLoading}
      loadingText="Загрузка классов…"
      disabled={disabled || !programId}
      size={size}
      noOptionsText={
        !programId
          ? 'Сначала выберите программу'
          : query.isError
            ? 'Ошибка загрузки'
            : 'Классы не найдены'
      }
      renderTags={(tagValue, getTagProps) =>
        tagValue.map((option, index) => {
          const { key, ...tagProps } = getTagProps({ index });
          return <Chip key={key} label={option.gradeLevelName} size="small" {...tagProps} />;
        })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={!programId ? 'Сначала выберите программу' : placeholder}
        />
      )}
      sx={[
        { '& .MuiAutocomplete-paper': { borderRadius: 2, mt: 0.5 } },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  );
};

export default GradeMultiSelect;

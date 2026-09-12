import { useState } from 'react';
import { Autocomplete, TextField, Chip, Typography, Link, IconButton, InputAdornment, Box } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import { useAuthState } from '../../../../app/providers/AuthProvider';
import { getErrorMessage } from '../../../../shared/utils/getErrorMessage';
import { ForbiddenError } from '../../../../shared/api/errors/ForbiddenError';
import { HEX_PATTERN } from '../../../../shared/ui/ColorPicker';

interface TagOption {
  id: string;
  name: string;
  color: string | null;
}

function isValidHex(color: string | null | undefined): color is string {
  return color != null && color !== '' && HEX_PATTERN.test(color);
}

function ColorSwatch({ color, size = 8 }: { color?: string | null; size?: number }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: '50%',
        flexShrink: 0,
        backgroundColor: isValidHex(color) ? color : 'action.disabled',
      }}
    />
  );
}

interface TagInputProps {
  value: string[];
  onChange: (tagIds: string[]) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  size?: 'small' | 'medium';
  canCreate?: boolean;
  onCreateTag?: () => void;
}

function useTagSearch(enabled: boolean) {
  return useQuery({
    queryKey: ['tags', 'list'],
    queryFn: async (): Promise<TagOption[]> => {
      const data = await apiClient.get<{ id: string; name: string; color: string | null }[]>(
        API_ENDPOINTS.assessment.tags,
      );
      return data.map((t) => ({ id: t.id, name: t.name, color: t.color }));
    },
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}

function getTagFetchError(error: unknown): string {
  if (error instanceof ForbiddenError) {
    return 'Нет прав для просмотра тегов';
  }
  return getErrorMessage(error);
}

export const TagInput: React.FC<TagInputProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Теги',
  placeholder = 'Выберите теги',
  size = 'small',
  canCreate = false,
  onCreateTag,
}) => {
  const { isAuthenticated } = useAuthState();
  const [inputValue, setInputValue] = useState('');
  const query = useTagSearch(isAuthenticated);
  const options = query.data ?? [];

  const selectedOptions = value
    .map((id) => options.find((o) => o.id === id))
    .filter((o): o is TagOption => o != null);

  return (
    <Autocomplete<TagOption, true, false, false>
      multiple
      value={selectedOptions}
      onChange={(_event, next) => onChange(next.map((o) => o.id))}
      inputValue={inputValue}
      onInputChange={(_event, next, reason) => {
        if (reason === 'input') setInputValue(next);
      }}
      options={options}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      filterOptions={(opts) => opts}
      loading={query.isLoading}
      loadingText="Загрузка тегов…"
      disabled={disabled}
      size={size}
      noOptionsText={query.isError ? getTagFetchError(query.error) : 'Теги не найдены'}
      renderTags={(tagValue, getTagProps) =>
        tagValue.map((option, index) => {
          const { key, ...tagProps } = getTagProps({ index });
          return (
            <Chip
              key={key}
              label={option.name}
              size="small"
              icon={<ColorSwatch color={option.color} />}
              {...tagProps}
            />
          );
        })
      }
      renderOption={(_props, option) => (
        <li {..._props}>
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
            <ColorSwatch color={option.color} />
            {option.name}
          </Box>
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          error={query.isError}
          helperText={
            query.isError ? (
              <Typography variant="caption" component="span">
                {getTagFetchError(query.error)}
                {!(query.error instanceof ForbiddenError) && (
                  <>
                    {'. '}
                    <Link
                      component="button"
                      variant="caption"
                      onClick={(e) => {
                        e.preventDefault();
                        query.refetch();
                      }}
                    >
                      Повторить
                    </Link>
                  </>
                )}
              </Typography>
            ) : undefined
          }
          InputProps={{
            ...params.InputProps,
            endAdornment: (
              <>
                {canCreate && (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Создать тег"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateTag?.();
                      }}
                      disabled={disabled}
                      sx={{ mr: -0.5 }}
                    >
                      <AddIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                )}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
      sx={{
        '& .MuiAutocomplete-paper': { borderRadius: 2, mt: 0.5 },
      }}
    />
  );
};

export default TagInput;

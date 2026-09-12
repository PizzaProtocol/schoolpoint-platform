import { useState, useCallback, useRef } from 'react';
import {
  Box, Typography, Popover, Chip, CircularProgress, FormHelperText, FormLabel,
} from '@mui/material';
import { Check as CheckIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import { getErrorMessage } from '../../../../shared/utils/getErrorMessage';

interface ProgramGradeOption {
  id: number;
  gradeLevelName: string;
}

interface ProgramGradeMultiSelectProps {
  value: number[];
  onChange: (value: number[]) => void;
  programId: number | null;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  label?: string;
  size?: 'small' | 'medium';
}

function useProgramGrades(programId: number | null, enabled: boolean) {
  return useQuery({
    queryKey: ['programs', programId, 'grades'],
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

function getSummaryText(selected: ProgramGradeOption[]): string {
  if (selected.length === 0) return '';
  if (selected.length <= 3) {
    return selected.map((o) => o.gradeLevelName).join(' · ');
  }
  return `${selected.length} классов выбрано`;
}

export const ProgramGradeMultiSelect: React.FC<ProgramGradeMultiSelectProps> = ({
  value,
  onChange,
  programId,
  disabled = false,
  error = false,
  helperText,
  label = 'Классы',
  size = 'small',
}) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const fieldRef = useRef<HTMLDivElement>(null);

  const query = useProgramGrades(programId, programId != null);
  const options = query.data ?? [];

  const selectedOptions = value
    .map((id) => options.find((o) => o.id === id))
    .filter((o): o is ProgramGradeOption => o != null);

  const isOpen = Boolean(anchorEl);
  const isDisabled = disabled || !programId;
  const isLoading = query.isLoading;
  const isError = query.isError;

  const handleOpen = useCallback(() => {
    if (isDisabled) return;
    setAnchorEl(fieldRef.current);
  }, [isDisabled]);

  const handleClose = useCallback(() => {
    setAnchorEl(null);
  }, []);

  const handleToggle = useCallback((optionId: number) => {
    const next = value.includes(optionId)
      ? value.filter((id) => id !== optionId)
      : [...value, optionId];
    onChange(next);
  }, [value, onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (isDisabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (isOpen) {
        handleClose();
      } else {
        handleOpen();
      }
    } else if (e.key === 'Escape' && isOpen) {
      handleClose();
    }
  }, [isDisabled, isOpen, handleOpen, handleClose]);

  const summaryText = getSummaryText(selectedOptions);

  let displayText = summaryText || 'Выберите классы';
  if (!programId) displayText = 'Сначала выберите программу';
  if (isLoading && programId) displayText = 'Загрузка классов…';

  return (
    <Box>
      <FormLabel
        sx={{ mb: 0.5, fontSize: '0.875rem', color: 'text.primary', fontWeight: 500 }}
      >
        {label}
      </FormLabel>
      <Box
        ref={fieldRef}
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={label}
        tabIndex={isDisabled ? -1 : 0}
        onClick={handleOpen}
        onKeyDown={handleKeyDown}
        sx={{
          display: 'flex',
          alignItems: 'center',
          minHeight: size === 'small' ? 40 : 48,
          px: 1.5,
          border: '1px solid',
          borderColor: error ? 'error.main' : isOpen ? 'primary.main' : 'divider',
          borderRadius: 1,
          cursor: isDisabled ? 'default' : 'pointer',
          bgcolor: isDisabled ? 'action.disabledBackground' : 'background.paper',
          opacity: isDisabled ? 0.6 : 1,
          transition: 'border-color 0.15s, box-shadow 0.15s',
          '&:hover': isDisabled ? undefined : { borderColor: 'text.secondary' },
          '&:focus-visible': {
            outline: 'none',
            borderColor: 'primary.main',
            boxShadow: (theme) => `0 0 0 2px ${theme.palette.primary.main}25`,
          },
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {isLoading && programId ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={16} />
              <Typography variant="body2" color="text.secondary">
                {displayText}
              </Typography>
            </Box>
          ) : selectedOptions.length > 0 && selectedOptions.length <= 3 ? (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
              {selectedOptions.map((opt) => (
                <Chip
                  key={opt.id}
                  label={opt.gradeLevelName}
                  size="small"
                  onDelete={(e) => {
                    e.stopPropagation();
                    handleToggle(opt.id);
                  }}
                  sx={{ height: 24 }}
                />
              ))}
            </Box>
          ) : selectedOptions.length > 3 ? (
            <Typography variant="body2" color="text.primary">
              {summaryText}
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {displayText}
            </Typography>
          )}
        </Box>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ ml: 1, fontSize: '1.2rem', lineHeight: 1, flexShrink: 0 }}
        >
          ▾
        </Typography>
      </Box>

      {helperText && !isOpen && (
        <FormHelperText error={error} sx={{ ml: 1.5 }}>
          {helperText}
        </FormHelperText>
      )}

      <Popover
        open={isOpen}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.5,
              minWidth: anchorEl ? anchorEl.offsetWidth : 280,
              maxWidth: 400,
              borderRadius: 2,
              boxShadow: (theme) => theme.shadows[8],
            },
          },
        }}
      >
        <Box sx={{ p: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>
            Классы
          </Typography>

          {isError && (
            <Typography variant="body2" color="error" sx={{ mb: 1 }}>
              {getErrorMessage(query.error)}
            </Typography>
          )}

          {!isError && options.length === 0 && !isLoading && (
            <Typography variant="body2" color="text.secondary">
              {programId ? 'Классы не найдены' : 'Сначала выберите программу'}
            </Typography>
          )}

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
              gap: 1,
            }}
            role="listbox"
            aria-label="Доступные классы"
          >
            {options.map((option) => {
              const selected = value.includes(option.id);
              return (
                <Box
                  key={option.id}
                  role="option"
                  aria-selected={selected}
                  tabIndex={0}
                  onClick={() => handleToggle(option.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggle(option.id);
                    }
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.5,
                    py: 1,
                    px: 0.5,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: selected ? 'primary.main' : 'divider',
                    bgcolor: selected ? 'primary.main' + '15' : 'background.paper',
                    cursor: 'pointer',
                    userSelect: 'none',
                    transition: 'all 0.15s',
                    '&:hover': {
                      borderColor: selected ? 'primary.main' : 'text.secondary',
                      bgcolor: selected ? 'primary.main' + '20' : 'action.hover',
                    },
                    '&:focus-visible': {
                      outline: 'none',
                      borderColor: 'primary.main',
                      boxShadow: (theme) => `0 0 0 2px ${theme.palette.primary.main}25`,
                    },
                  }}
                >
                  {selected && (
                    <CheckIcon sx={{ fontSize: 16, color: 'primary.main' }} />
                  )}
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: selected ? 600 : 400,
                      color: selected ? 'primary.main' : 'text.primary',
                    }}
                  >
                    {option.gradeLevelName}
                  </Typography>
                </Box>
              );
            })}
          </Box>

          {options.length > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, display: 'block' }}>
              Выбрано: {value.length}
            </Typography>
          )}
        </Box>
      </Popover>
    </Box>
  );
};

export default ProgramGradeMultiSelect;

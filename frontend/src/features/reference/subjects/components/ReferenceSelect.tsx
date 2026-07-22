import {
  Autocomplete, ListItemText, TextField, createFilterOptions,
  Box, IconButton, Typography, Skeleton,
  type FilterOptionsState,
} from '@mui/material';
import { MaterialSymbol } from '../../../../shared/design-system';
import { EmptyReferenceState } from './EmptyReferenceState';

interface ReferenceItem {
  id: number;
  name: string;
}

interface CreateOption {
  __isCreate__: true;
  inputValue: string;
}

type AutocompleteOption<T> = T | CreateOption;

interface ReferenceSelectProps<T extends ReferenceItem> {
  label: string;
  value: number | null | undefined;
  onChange: (id: number | null | undefined) => void;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;

  // Data
  items: T[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;

  // Creation
  canCreate: boolean;
  createButtonLabel: string;
  createDropdownLabel: string;
  emptyTitle: string;
  emptyDescription: string;

  // Quick create
  onQuickCreate: () => void;
  onSelectCreateNew: (inputValue: string) => void;
}

const filter = createFilterOptions<AutocompleteOption<ReferenceItem>>({
  stringify: (option) => ('__isCreate__' in option ? option.inputValue : option.name),
});

function isCreateOption<T extends object>(option: AutocompleteOption<T>): option is CreateOption {
  return '__isCreate__' in option;
}

export function ReferenceSelect<T extends ReferenceItem>({
  label, value, onChange, disabled, error, helperText,
  items, isLoading, isError, onRetry,
  canCreate, createButtonLabel, createDropdownLabel,
  emptyTitle, emptyDescription,
  onQuickCreate, onSelectCreateNew,
}: ReferenceSelectProps<T>) {
  const selected = items.find((item) => item.id === value) ?? null;

  if (isLoading) {
    return (
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {label}
        </Typography>
        <Skeleton variant="rounded" height={40} sx={{ borderRadius: 1 }} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {label}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Failed to load"
            error
            disabled
            sx={{ flex: 1 }}
          />
          <IconButton onClick={onRetry} size="small" color="primary">
            <MaterialSymbol name="refresh" />
          </IconButton>
        </Box>
      </Box>
    );
  }

  if (items.length === 0) {
    return (
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {label}
        </Typography>
        {canCreate ? (
          <EmptyReferenceState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={createButtonLabel}
            onAction={onQuickCreate}
          />
        ) : (
          <TextField
            fullWidth
            size="small"
            label={label}
            value=""
            disabled
            error={error}
            helperText={helperText || emptyTitle}
          />
        )}
      </Box>
    );
  }

  const options: AutocompleteOption<T>[] = canCreate
    ? [...items, { __isCreate__: true as const, inputValue: '' }]
    : items;

  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
      <Autocomplete
        value={selected}
        onChange={(_, newValue) => {
          if (newValue && '__isCreate__' in newValue) {
            onSelectCreateNew(newValue.inputValue);
            return;
          }
          onChange((newValue as T)?.id ?? null);
        }}
        options={options}
        getOptionLabel={(option) => isCreateOption(option)
          ? createDropdownLabel
          : option.name}
        isOptionEqualToValue={(o, v) => !isCreateOption(o) && !isCreateOption(v) && o.id === v.id}
        filterOptions={(filteredOptions, params) => {
          const filtered = filter(filteredOptions as AutocompleteOption<ReferenceItem>[], params as FilterOptionsState<AutocompleteOption<ReferenceItem>>) as AutocompleteOption<T>[];
          if (canCreate && !disabled) {
            const exists = items.some((o) =>
              o.name.toLowerCase() === params.inputValue?.toLowerCase().trim()
            );
            if (!exists && params.inputValue) {
              filtered.push({ __isCreate__: true as const, inputValue: params.inputValue.trim() });
            }
          }
          return filtered;
        }}
        disabled={disabled}
        sx={{ flex: 1 }}
        renderOption={(props, option) => {
          if (isCreateOption(option)) {
            return (
              <li {...props} key="create">
                <ListItemText
                  primary={`${createDropdownLabel}${option.inputValue ? ` "${option.inputValue}"` : ''}`}
                  primaryTypographyProps={{ color: 'primary', fontWeight: 500 }}
                />
              </li>
            );
          }
          const item = option as T;
          return <li {...props} key={item.id}>{item.name}</li>;
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label={label}
            error={error}
            helperText={helperText}
          />
        )}
        noOptionsText={canCreate ? createDropdownLabel : undefined}
      />
      {canCreate && (
        <IconButton
          onClick={onQuickCreate}
          size="small"
          sx={{ mt: 0.5 }}
          color="primary"
          disabled={disabled}
        >
          <MaterialSymbol name="add" />
        </IconButton>
      )}
    </Box>
  );
}

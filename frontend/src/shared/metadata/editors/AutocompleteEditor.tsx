import type { FC, SyntheticEvent } from 'react';
import type { EditorContext } from '../registries/EditorRegistry';
import { Autocomplete, TextField } from '@mui/material';
import { editorRegistry } from '../registries/EditorRegistry';

const AutocompleteEditor: FC<EditorContext> = ({ field, value, onChange, error, disabled }) => (
  <Autocomplete
    fullWidth
    size="small"
    options={field.options ?? []}
    value={field.options?.find((o) => o.value === value) ?? null}
    onChange={(_event: SyntheticEvent, newValue: { value: string | number | boolean; label: string } | null) => {
      onChange(newValue?.value);
    }}
    disabled={disabled}
    renderInput={(params) => (
      <TextField
        {...params}
        label={field.label}
        placeholder={field.placeholder}
        error={!!error}
        helperText={error}
      />
    )}
  />
);

editorRegistry.register({
  name: 'autocomplete',
  component: AutocompleteEditor,
  fieldTypes: ['autocomplete'],
  priority: 0,
});

export default AutocompleteEditor;

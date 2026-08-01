import type { FC } from 'react';
import type { EditorContext } from '../registries/EditorRegistry';
import { TextField, MenuItem } from '@mui/material';
import { editorRegistry } from '../registries/EditorRegistry';

const SelectEditor: FC<EditorContext> = ({ field, value, onChange, error, disabled }) => (
  <TextField
    fullWidth
    size="small"
    select
    label={field.label}
    value={value ?? ''}
    onChange={(e) => onChange(e.target.value)}
    error={!!error}
    helperText={error}
    disabled={disabled}
    SelectProps={{
      multiple: field.type === 'multiselect',
    }}
  >
    {!field.required && field.type !== 'multiselect' && (
      <MenuItem value="">
        <em>None</em>
      </MenuItem>
    )}
    {field.options?.map((opt) => (
      <MenuItem key={String(opt.value)} value={opt.value as string}>
        {opt.label}
      </MenuItem>
    ))}
  </TextField>
);

editorRegistry.register({
  name: 'select',
  component: SelectEditor,
  fieldTypes: ['select', 'multiselect', 'status'],
  priority: 0,
});

export default SelectEditor;

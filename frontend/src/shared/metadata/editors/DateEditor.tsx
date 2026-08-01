import type { FC } from 'react';
import type { EditorContext } from '../registries/EditorRegistry';
import { TextField } from '@mui/material';
import { editorRegistry } from '../registries/EditorRegistry';

const DateEditor: FC<EditorContext> = ({ field, value, onChange, error, disabled }) => {
  const inputType = field.type === 'time' ? 'time' : field.type === 'datetime' ? 'datetime-local' : 'date';
  return (
    <TextField
      fullWidth
      size="small"
      type={inputType}
      label={field.label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      error={!!error}
      helperText={error}
      disabled={disabled}
      InputLabelProps={{ shrink: true }}
    />
  );
};

editorRegistry.register({
  name: 'date',
  component: DateEditor,
  fieldTypes: ['date'],
  priority: 0,
});

editorRegistry.register({
  name: 'datetime',
  component: DateEditor,
  fieldTypes: ['datetime'],
  priority: 0,
});

editorRegistry.register({
  name: 'time',
  component: DateEditor,
  fieldTypes: ['time'],
  priority: 0,
});

export default DateEditor;

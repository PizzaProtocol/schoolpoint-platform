import type { FC } from 'react';
import type { EditorContext } from '../registries/EditorRegistry';
import { TextField } from '@mui/material';
import { editorRegistry } from '../registries/EditorRegistry';

const NumberEditor: FC<EditorContext> = ({ field, value, onChange, error, disabled }) => (
  <TextField
    fullWidth
    size="small"
    label={field.label}
    placeholder={field.placeholder}
    type="number"
    value={value ?? ''}
    onChange={(e) => {
      const v = e.target.value;
      onChange(v === '' ? undefined : Number(v));
    }}
    error={!!error}
    helperText={error}
    disabled={disabled}
    inputProps={{
      min: field.min,
      max: field.max,
      step: field.decimal ? 1 / Math.pow(10, field.decimal) : undefined,
    }}
    InputProps={{
      startAdornment: field.prefix ? <span style={{ marginRight: 4 }}>{field.prefix}</span> : undefined,
      endAdornment: field.suffix ? <span style={{ marginLeft: 4 }}>{field.suffix}</span> : undefined,
    }}
  />
);

editorRegistry.register({
  name: 'number',
  component: NumberEditor,
  fieldTypes: ['number', 'decimal', 'currency'],
  priority: 0,
});

export default NumberEditor;

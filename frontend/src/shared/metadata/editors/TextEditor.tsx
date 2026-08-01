import type { FC } from 'react';
import type { EditorContext } from '../registries/EditorRegistry';
import { TextField } from '@mui/material';
import { editorRegistry } from '../registries/EditorRegistry';

const TextEditor: FC<EditorContext> = ({ field, value, onChange, error, disabled }) => (
  <TextField
    fullWidth
    size="small"
    label={field.label}
    placeholder={field.placeholder}
    value={value ?? ''}
    onChange={(e) => onChange(e.target.value)}
    error={!!error}
    helperText={error}
    disabled={disabled}
    multiline={field.multiline}
    rows={field.rows}
    inputProps={{
      maxLength: field.maxLength,
      minLength: field.minLength,
    }}
  />
);

editorRegistry.register({
  name: 'text',
  component: TextEditor,
  fieldTypes: ['text', 'email', 'phone', 'url', 'password', 'markdown'],
  priority: 0,
});

editorRegistry.register({
  name: 'textarea',
  component: TextEditor,
  fieldTypes: ['textarea', 'markdown', 'richtext'],
  priority: 0,
});

export default TextEditor;

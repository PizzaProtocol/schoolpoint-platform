import type { FC } from 'react';
import type { EditorContext } from '../registries/EditorRegistry';
import { FormControlLabel, Switch } from '@mui/material';
import { editorRegistry } from '../registries/EditorRegistry';

const SwitchEditor: FC<EditorContext> = ({ field, value, onChange, disabled }) => (
  <FormControlLabel
    control={
      <Switch
        checked={Boolean(value)}
        onChange={(_, checked) => onChange(checked)}
        disabled={disabled}
      />
    }
    label={field.label}
  />
);

editorRegistry.register({
  name: 'switch',
  component: SwitchEditor,
  fieldTypes: ['boolean'],
  priority: 0,
});

export default SwitchEditor;

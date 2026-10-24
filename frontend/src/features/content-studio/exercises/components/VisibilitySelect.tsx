import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import type { SxProps } from '@mui/material';
import { VISIBILITY_SCOPE_OPTIONS } from '../types/Exercise';
import type { VisibilityScope } from '../../topics/types/Topic';

interface VisibilitySelectProps {
  value: VisibilityScope;
  onChange: (scope: VisibilityScope) => void;
  disabled?: boolean;
  label?: string;
  size?: 'small' | 'medium';
  sx?: SxProps;
}

export const VisibilitySelect: React.FC<VisibilitySelectProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Видимость',
  size = 'small',
  sx,
}) => {
  return (
    <FormControl size={size} disabled={disabled} fullWidth sx={sx}>
      <InputLabel>{label}</InputLabel>
      <Select
        value={value}
        label={label}
        onChange={(e) => onChange(e.target.value as VisibilityScope)}
      >
        {VISIBILITY_SCOPE_OPTIONS.map((opt) => (
          <MenuItem key={opt.value} value={opt.value}>
            {opt.label}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};

export default VisibilitySelect;

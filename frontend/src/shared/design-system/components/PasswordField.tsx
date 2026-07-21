import React, { useState, useMemo } from 'react';
import { IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';

export type PasswordFieldProps = Omit<TextFieldProps, 'type'>;

export const PasswordField: React.FC<PasswordFieldProps> = ({ slotProps, ...props }) => {
  const [visible, setVisible] = useState(false);
  const { t } = useTranslation();

  const mergedSlotProps = useMemo<TextFieldProps['slotProps']>(
    () => ({
      ...slotProps,
      input: {
        ...(slotProps?.input),
        endAdornment: (
          <InputAdornment position="end">
            <IconButton
              onClick={() => setVisible((v) => !v)}
              onMouseDown={(e) => e.preventDefault()}
              edge="end"
              size="small"
              aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
              sx={{
                color: 'rgba(255,255,255,0.45)',
                transition: 'color 200ms ease',
                '&:hover': { color: 'rgba(255,255,255,0.7)' },
                mr: 1,
              }}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </IconButton>
          </InputAdornment>
        ),
      },
    }),
    [slotProps, visible, t],
  );

  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      slotProps={mergedSlotProps}
    />
  );
};

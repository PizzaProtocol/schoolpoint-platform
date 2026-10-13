import React, { useState, useMemo } from 'react';
import { IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';

export type PasswordFieldProps = Omit<TextFieldProps, 'type'> & {
  visibilityToggleTestId?: string;
};

export const PasswordField: React.FC<PasswordFieldProps> = ({ slotProps, visibilityToggleTestId, ...props }) => {
  const [visible, setVisible] = useState(false);
  const { t } = useTranslation();

  const inputTestId = (slotProps?.htmlInput as Record<string, unknown> | undefined)?.[
    'data-testid'
  ] as string | undefined;
  const toggleTestId = visibilityToggleTestId ?? (inputTestId ? `${inputTestId}-visibility-toggle` : undefined);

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
              data-testid={toggleTestId}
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
    [slotProps, visible, t, toggleTestId],
  );

  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      slotProps={mergedSlotProps}
    />
  );
};

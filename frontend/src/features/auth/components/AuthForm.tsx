import React, { type ReactNode } from 'react';
import { Box } from '@mui/material';

interface AuthFormProps {
  onSubmit: (e: React.FormEvent) => void;
  loading?: boolean;
  children: ReactNode;
}

export const AuthForm: React.FC<AuthFormProps> = ({ onSubmit, loading, children }) => {
  return (
    <Box
      component="form"
      onSubmit={onSubmit}
      noValidate
      sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%' }}
    >
      {React.Children.map(children, (child) => {
        if (React.isValidElement(child)) {
          return loading
            ? React.cloneElement(child as React.ReactElement<{ disabled?: boolean }>, { disabled: true })
            : child;
        }
        return child;
      })}
    </Box>
  );
};

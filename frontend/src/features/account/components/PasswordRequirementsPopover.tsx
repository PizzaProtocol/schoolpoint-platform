import React from 'react';
import { Popover, Box, Stack, Typography } from '@mui/material';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { createPasswordChecks } from '../../../shared/validation/password';

interface PasswordRequirementsProps {
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  passwordValue: string;
}

export const PasswordRequirementsPopover: React.FC<PasswordRequirementsProps> = ({
  anchorEl,
  open,
  onClose,
  passwordValue,
}) => {
  const checks = createPasswordChecks(passwordValue);

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{
        vertical: 'bottom',
        horizontal: 'left',
      }}
      transformOrigin={{
        vertical: 'top',
        horizontal: 'left',
      }}
      slotProps={{
        paper: {
          sx: {
            width: 320,
            p: 2.5,
            mt: 1,
            bgcolor: 'background.paper',
            color: 'text.primary',
            border: '1px solid',
            borderColor: 'divider',
            backgroundImage: 'none',
          },
        },
      }}
      disableAutoFocus
      disableEnforceFocus
    >
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
          Password requirements
        </Typography>

        <Stack spacing={1.5}>
          <RequirementRow text="At least 8 characters" isMet={checks.length} />
          <RequirementRow text="At least 1 digit" isMet={checks.digit} />
          <RequirementRow text="At least 1 uppercase letter" isMet={checks.uppercase} />
          <RequirementRow text="At least 1 lowercase letter" isMet={checks.lowercase} />
          <RequirementRow text="At least 1 special character" isMet={checks.special} />
        </Stack>
      </Box>
    </Popover>
  );
};

const RequirementRow: React.FC<{ text: string; isMet: boolean }> = ({
  text,
  isMet,
}) => (
  <Stack direction="row" spacing={1.2} alignItems="center">
    <Box
      sx={{
        color: isMet ? 'success.main' : 'text.disabled',
        display: 'inline-flex',
        flexShrink: 0,
        lineHeight: 0,
      }}
    >
      <MaterialSymbol
        name={isMet ? 'check_circle' : 'radio_button_unchecked'}
        size={16}
      />
    </Box>
    <Typography
      variant="body2"
      sx={{
        color: isMet ? 'text.primary' : 'text.secondary',
        whiteSpace: 'nowrap',
        fontSize: '0.85rem',
        lineHeight: 1,
      }}
    >
      {text}
    </Typography>
  </Stack>
);

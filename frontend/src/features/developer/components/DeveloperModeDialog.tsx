import React from 'react';
import { ConfirmDialog } from '../../../shared/design-system';

interface DeveloperModeDialogProps {
  mode: 'enable' | 'disable';
  open: boolean;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIG = {
  enable: {
    title: 'Enable Developer Mode?',
    message:
      'Developer Mode grants access to development tools that may perform destructive operations. The session will remain active for approximately 15 minutes.',
    confirmLabel: 'Enable',
    confirmColor: 'primary' as const,
  },
  disable: {
    title: 'Disable Developer Mode?',
    message: 'The current Developer Session will be terminated immediately.',
    confirmLabel: 'Disable',
    confirmColor: 'error' as const,
  },
} as const;

export const DeveloperModeDialog: React.FC<DeveloperModeDialogProps> = ({
  mode,
  open,
  isPending = false,
  onConfirm,
  onCancel,
}) => {
  const config = CONFIG[mode];

  return (
    <ConfirmDialog
      open={open}
      title={config.title}
      message={config.message}
      confirmLabel={config.confirmLabel}
      confirmColor={config.confirmColor}
      isPending={isPending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
};

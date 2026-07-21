import React from 'react';
import { Chip, type ChipProps } from '@mui/material';
import { tokens } from '../tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { Role } from '../../types/rbac';
import { getRoleMetadata } from '../../rbac/utils/getRoleMetadata';

export type RoleKey = Role;

interface RoleBadgeProps extends Omit<ChipProps, 'color' | 'label'> {
  role: Role;
  customLabel?: string;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role, customLabel, sx, ...rest }) => {
  const { t } = useTranslation();
  const meta = getRoleMetadata(role);
  const color = tokens.role[role.toLowerCase() as keyof typeof tokens.role] ?? tokens.brand.primary;

  return (
    <Chip
      size="small"
      label={customLabel ?? t(meta.translationKey)}
      sx={{
        backgroundColor: `${color}1F`,
        color,
        fontWeight: tokens.font.weightLabel,
        border: `1px solid ${color}33`,
        ...sx,
      }}
      {...rest}
    />
  );
};

export type StatusKey = 'ACTIVE' | 'PENDING_EMAIL_VERIFICATION' | 'BLOCKED' | 'DELETED';

interface StatusBadgeProps extends Omit<ChipProps, 'color' | 'label'> {
  status: StatusKey;
  customLabel?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  customLabel,
  sx,
  ...rest
}) => {
  const { t } = useTranslation();

  const statusMeta: Record<StatusKey, { color: string; label: string }> = {
    ACTIVE: { color: tokens.semantic.success, label: t('status.ACTIVE') },
    PENDING_EMAIL_VERIFICATION: { color: tokens.semantic.warning, label: t('status.PENDING_EMAIL_VERIFICATION') },
    BLOCKED: { color: tokens.semantic.error, label: t('status.BLOCKED') },
    DELETED: { color: tokens.dark.textMuted, label: t('status.DELETED') },
  };

  const meta = statusMeta[status] ?? { color: tokens.dark.textMuted, label: status };

  return (
    <Chip
      size="small"
      label={customLabel ?? meta.label}
      sx={{
        backgroundColor: `${meta.color}1F`,
        color: meta.color,
        fontWeight: tokens.font.weightLabel,
        border: `1px solid ${meta.color}33`,
        ...sx,
      }}
      {...rest}
    />
  );
};

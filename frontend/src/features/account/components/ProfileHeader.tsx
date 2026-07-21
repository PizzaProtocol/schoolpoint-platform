import React from 'react';
import {
  Box,
  Stack,
  Typography,
  Avatar,
  Chip,
} from '@mui/material';
import { motion } from 'framer-motion';
import { StatusBadge, RoleBadge } from '../../../shared/design-system/components/RoleBadge';
import { useAuth } from '../../../app/providers/AuthProvider';
import { tokens } from '../../../shared/design-system';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { getUserInitials, getUserDisplayName } from '../../../shared/utils/userHelpers';
import { roleKey } from '../pages/account-sections.helpers';

export const ProfileHeader: React.FC = () => {
  const { user } = useAuth();
  const formatDate = useFormatDate();
  const { t } = useTranslation();
  if (!user) return null;

  const initials = getUserInitials(user) || '?';

  // Resolve the primary role ONCE.
  // Backend may legitimately return primaryRole = null.
  // In that case the UI displays "Unassigned".
  // The frontend never invents or derives a role.
  const role = roleKey(user.primaryRole);
  const roleLabel = role
    ? t(`roles.${role}` as 'roles.SYSTEM_ADMIN')
    : t('roles.UNASSIGNED');

  const roleDisplay = role ? (
    <RoleBadge role={role} />
  ) : (
    <Chip
      size="small"
      label={roleLabel}
      sx={{
        backgroundColor: 'action.hover',
        color: 'text.secondary',
        fontWeight: tokens.font.weightLabel,
        border: '1px solid',
        borderColor: 'divider',
      }}
    />
  );

  return (
    <Box
      component={motion.div}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      sx={{
        width: '100%',
        boxSizing: 'border-box',
        p: 3,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'background.paper',
        boxShadow: tokens.elevation.l1,
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={3}
        alignItems={{ xs: 'center', sm: 'flex-start' }}
      >
        <Avatar
          sx={{
            width: 80,
            height: 80,
            borderRadius: '50%',
            backgroundColor: 'primary.main',
            boxShadow: tokens.elevation.l1,
            border: '4px solid',
            borderColor: 'background.paper',
            color: 'primary.contrastText',
            fontSize: 28,
            fontWeight: 700,
          }}
        >
          {initials}
        </Avatar>

        <Box sx={{ flex: 1, minWidth: 0, textAlign: { xs: 'center', sm: 'left' } }}>
          <Typography
            variant="h5"
            sx={{
              fontWeight: 700,
              letterSpacing: '-0.01em',
            }}
          >
            {getUserDisplayName(user)}
          </Typography>
          <Stack
            direction="row"
            spacing={1.5}
            alignItems="center"
            flexWrap="wrap"
            justifyContent={{ xs: 'center', sm: 'flex-start' }}
            sx={{ mt: 0.5 }}
          >
            <StatusBadge status={user.status} />
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {user.email ?? '—'}
            </Typography>
          </Stack>
          <Box sx={{ mt: 1.5 }}>
            {roleDisplay}
          </Box>
        </Box>
      </Stack>

      <Stack
        direction="row"
        spacing={4}
        sx={{
          mt: 3,
          pt: 3,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box>
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {t('profile.header.memberSince')}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
            {formatDate(user.createdAt)}
          </Typography>
        </Box>
        <Box>
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {t('profile.header.systemRole')}
          </Typography>
          <Box sx={{ mt: 0.5 }}>
            {roleDisplay}
          </Box>
        </Box>
      </Stack>
    </Box>
  );
};

import React from 'react';
import { Alert, Box, Typography, Grid, Chip } from '@mui/material';
import LockResetIcon from '@mui/icons-material/LockReset';
import { SettingsSection } from '../../components/SettingsLayout';
import { ProfileHeader } from '../../components/ProfileHeader';
import { SectionCard, InfoRow, StatusBadge, RoleBadge, tokens } from '../../../../shared/design-system';
import { useAuth } from '../../../../app/providers/AuthProvider';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { roleKey } from '../account-sections.helpers';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';

export const ProfileGeneralSection: React.FC = () => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const formatDate = useFormatDate();

  if (!user) return null;

  // Resolve the primary role. If the backend does not supply a
  // primaryRole, we render the "UNASSIGNED" indicator instead of
  // silently substituting a different role.
  const role = roleKey(user.primaryRole);

  return (
    <SettingsSection>
      {user.mustChangePassword && (
        <Alert
          severity="warning"
          icon={<LockResetIcon fontSize="small" />}
          sx={{ mb: tokens.spacing.s1 }}
          data-testid="profile-must-change-password"
        >
          {t('profile.general.mustChangePasswordWarning')}
        </Alert>
      )}

      <Box
        sx={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: tokens.spacing.s3,
          minWidth: 0,
        }}
      >
        <ProfileHeader />

        <Grid container spacing={{ xs: 2, md: 3 }}>
          <Grid item xs={12} md={6}>
            <SectionCard
              index={1}
              title={t('profile.general.basicInfo')}
              description={t('profile.general.basicInfoDesc')}
            >
              <Box>
                <InfoRow
                  label={t('profile.general.username')}
                  value={
                    <Typography variant="body2">{user.username}</Typography>
                  }
                />
                <InfoRow
                  label={t('profile.general.displayName')}
                  value={
                    <Typography variant="body2">
                      {user.displayName || '—'}
                    </Typography>
                  }
                />
                <InfoRow
                  label={t('profile.general.email')}
                  value={
                    <Typography
                      variant="body2"
                      sx={{ wordBreak: 'break-all' }}
                    >
                      {user.email}
                    </Typography>
                  }
                />
              </Box>
            </SectionCard>
          </Grid>

          <Grid item xs={12} md={6}>
            <SectionCard
              index={2}
              title={t('profile.general.statusAndRole')}
              description={t('profile.general.statusAndRoleDesc')}
            >
              <Box>
                <InfoRow
                  label={t('profile.general.status')}
                  value={
                    <StatusBadge
                      status={user.status}
                    />
                  }
                />
                <InfoRow
                  label={t('profile.general.role')}
                  value={
                    role ? (
                      <RoleBadge role={role} />
                    ) : (
                      <Chip
                        size="small"
                        label={t('roles.UNASSIGNED')}
                        sx={{
                          backgroundColor: 'action.hover',
                          color: 'text.secondary',
                          fontWeight: tokens.font.weightLabel,
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      />
                    )
                  }
                />
                <InfoRow
                  label={t('profile.general.emailVerified')}
                  value={
                    <Typography variant="body2">
                      {user.emailVerified
                        ? t('users.emailVerified')
                        : t('users.emailNotVerified')}
                    </Typography>
                  }
                />
              </Box>
            </SectionCard>
          </Grid>

          <Grid item xs={12}>
            <SectionCard
              index={3}
              title={t('profile.general.activity')}
              description={t('profile.general.activityDesc')}
            >
              <Grid container spacing={3}>
                <Grid item xs={12} sm={6}>
                  <InfoRow
                    label={t('profile.general.joined')}
                    value={
                      <Typography variant="body2">
                        {user.createdAt ? formatDate(user.createdAt) : '—'}
                      </Typography>
                    }
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <InfoRow
                    label={t('profile.general.lastLogin')}
                    value={
                      <Typography variant="body2">
                        {user.lastLoginAt
                          ? formatDate(user.lastLoginAt)
                          : t('profile.general.lastLogin') + ': —'}
                      </Typography>
                    }
                  />
                </Grid>
              </Grid>
            </SectionCard>
          </Grid>
        </Grid>
      </Box>
    </SettingsSection>
  );
};

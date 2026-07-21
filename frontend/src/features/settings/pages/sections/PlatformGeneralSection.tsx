import React, { useState, useCallback } from 'react';
import { Box, Button, Stack, TextField, Typography, Snackbar, Alert } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { SectionCard, tokens } from '../../../../shared/design-system';
import { SettingsSection } from '../../../account/components/SettingsLayout';
import { sectionGap } from '../../../account/components/settings-layout.tokens';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

const MAX_DESCRIPTION_LENGTH = 500;

const PLATFORM_VERSION = '1.0.0';
const DB_VERSION = 'PostgreSQL 17';
const SCHEMA_VERSION = 'Flyway V108';
const BUILD_DATE = '2026-06-10';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateEmail = (email: string): string | null => {
  if (!email.trim()) return 'platformSettings.contactEmailRequired';
  if (!EMAIL_REGEX.test(email)) return 'platformSettings.contactEmailInvalid';
  return null;
};

export const PlatformGeneralSection: React.FC = () => {
  const { t } = useTranslation();

  const [platformName, setPlatformName] = useState('SchoolPoint');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState('support@schoolpoint.local');

  const [initial] = useState({
    platformName: 'SchoolPoint',
    description: '',
    contactEmail: 'support@schoolpoint.local',
  });

  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const isDirty =
    platformName !== initial.platformName ||
    description !== initial.description ||
    contactEmail !== initial.contactEmail;

  const handleSave = useCallback(() => {
    const emailError = validateEmail(contactEmail);
    if (emailError) {
      setSnackbar({ open: true, message: t(emailError as 'platformSettings.contactEmailRequired'), severity: 'error' });
      return;
    }
    setSnackbar({ open: true, message: t('common.saveChanges') + ' ✓', severity: 'success' });
  }, [contactEmail, t]);

  const handleReset = useCallback(() => {
    setPlatformName(initial.platformName);
    setDescription(initial.description);
    setContactEmail(initial.contactEmail);
  }, [initial]);

  const descCharsLeft = MAX_DESCRIPTION_LENGTH - description.length;

  return (
    <SettingsSection>
      <Box sx={{ display: 'grid', gap: sectionGap }}>

        {/* Card 1: Main Information */}
        <SectionCard
          index={0}
          title={t('platformSettings.general')}
          description={t('platformSettings.coreIdentity')}
          actions={
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={tokens.spacing.s1} sx={{ width: { xs: '100%', sm: 'auto' } }}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<RestartAltIcon />}
                onClick={handleReset}
                disabled={!isDirty}
                sx={{ width: { xs: '100%', sm: 'auto' } }}
              >
                {t('common.reset')}
              </Button>
              <Button
                variant="contained"
                size="small"
                startIcon={<SaveIcon />}
                onClick={handleSave}
                disabled={!isDirty}
                sx={{ width: { xs: '100%', sm: 'auto' } }}
              >
                {t('common.saveChanges')}
              </Button>
            </Stack>
          }
        >
          <Stack spacing={tokens.spacing.s3}>
            <TextField
              fullWidth
              label={t('platformSettings.platformName')}
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
              helperText={t('platformSettings.platformNameHelper')}
            />
            <TextField
              fullWidth
              multiline
              rows={3}
              label={t('platformSettings.platformDescription')}
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, MAX_DESCRIPTION_LENGTH))}
              helperText={`${descCharsLeft} / ${MAX_DESCRIPTION_LENGTH} ${t('platformSettings.characters')}`}
              inputProps={{ maxLength: MAX_DESCRIPTION_LENGTH }}
              sx={{
                '& .MuiFormHelperText-root': {
                  textAlign: 'right',
                  mt: 0.5,
                },
              }}
            />
            <TextField
              fullWidth
              type="email"
              label={t('platformSettings.contactEmail')}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              helperText={t('platformSettings.contactEmailHelper')}
              error={contactEmail.length > 0 && !EMAIL_REGEX.test(contactEmail)}
            />
          </Stack>
        </SectionCard>

        {/* Card 2: System Information (readonly) */}
        <SectionCard
          index={1}
          title={t('platformSettings.systemInfo')}
          description={t('platformSettings.systemInfoDesc')}
        >
          <Stack spacing={tokens.spacing.s2}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: 1, backgroundColor: 'action.hover' }}>
              <InfoOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
                  {t('platformSettings.platformVersion')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.25 }}>
                  {PLATFORM_VERSION}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: 1, backgroundColor: 'action.hover' }}>
              <InfoOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
                  {t('platformSettings.databaseVersion')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.25, fontFamily: 'monospace' }}>
                  {DB_VERSION}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: 1, backgroundColor: 'action.hover' }}>
              <InfoOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
                  {t('platformSettings.schemaVersion')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.25, fontFamily: 'monospace' }}>
                  {SCHEMA_VERSION}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: 1, backgroundColor: 'action.hover' }}>
              <InfoOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
                  {t('platformSettings.buildDate')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.25 }}>
                  {BUILD_DATE}
                </Typography>
              </Box>
            </Box>
          </Stack>
        </SectionCard>
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </SettingsSection>
  );
};

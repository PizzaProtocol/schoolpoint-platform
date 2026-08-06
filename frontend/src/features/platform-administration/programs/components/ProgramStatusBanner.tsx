import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Alert, AlertTitle, Button, Typography, CircularProgress,
} from '@mui/material';
import { OpenInNew as OpenInNewIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import type { Program, ProgramStatus } from '../types/Program';

interface ProgramStatusBannerProps {
  program: Program;
  isCreatingDraft?: boolean;
  onCreateDraft?: () => void;
}

const STATUS_KEY_SUFFIX: Record<ProgramStatus, 'Draft' | 'Published' | 'Archived'> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

const STATUS_SEVERITY: Record<ProgramStatus, 'info' | 'success' | 'warning'> = {
  DRAFT: 'info',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

export const ProgramStatusBanner: React.FC<ProgramStatusBannerProps> = ({
  program,
  isCreatingDraft = false,
  onCreateDraft,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (!program) return null;

  const keySuffix = STATUS_KEY_SUFFIX[program.status];

  return (
    <Alert
      role="status"
      aria-live="polite"
      severity={STATUS_SEVERITY[program.status]}
      sx={{
        alignItems: 'flex-start',
        width: '100%',
        boxSizing: 'border-box',
        '& .MuiAlert-icon': {
          alignItems: 'center',
          mt: 0.25,
        },
        '& .MuiAlert-message': {
          width: '100%',
          minWidth: 0,
        },
      }}
    >
      <AlertTitle sx={{ mb: 0.5 }}>
        {t(`programs.banner${keySuffix}Title` as const)}
      </AlertTitle>

      <Typography variant="body2" color="text.secondary">
        {t(`programs.banner${keySuffix}Message` as const)}
      </Typography>

      {program.status === 'PUBLISHED' && (
        <>
          <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 600 }}>
            {t('programs.bannerPublishedEffectsTitle')}
          </Typography>
          <Box
            component="ul"
            sx={{ m: 0, mt: 0.5, p: 0, pl: 2.5, listStyleType: 'disc' }}
          >
            <Box component="li" sx={{ pl: 0.5, mt: 0.25 }}>
              <Typography variant="body2" color="text.secondary">
                {t('programs.bannerPublishedEffectSchool')}
              </Typography>
            </Box>
            <Box component="li" sx={{ pl: 0.5, mt: 0.25 }}>
              <Typography variant="body2" color="text.secondary">
                {t('programs.bannerPublishedEffectCopy')}
              </Typography>
            </Box>
            <Box component="li" sx={{ pl: 0.5, mt: 0.25 }}>
              <Typography variant="body2" color="text.secondary">
                {t('programs.bannerPublishedEffectAdmins')}
              </Typography>
            </Box>
          </Box>
        </>
      )}

      {program.status === 'DRAFT' && program.copiedFromProgramId != null && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1, flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary">
            {t('programs.versionOriginPrefix')}
          </Typography>
          <Button
            size="small"
            variant="text"
            endIcon={<OpenInNewIcon sx={{ fontSize: 12 }} />}
            onClick={() => navigate(`${ADMIN_ROUTES.programs}/${program.copiedFromProgramId}`)}
            sx={{ textTransform: 'none', p: 0, minWidth: 0, fontSize: 'inherit', verticalAlign: 'baseline' }}
            aria-label={t('programs.versionOpenOriginal')}
          >
            {t('programs.versionOpenOriginal')}
          </Button>
        </Box>
      )}

      {program.status === 'PUBLISHED' && onCreateDraft && (
        <Box sx={{ mt: 2, display: 'flex' }}>
          <Button
            variant="contained"
            color="primary"
            size="small"
            onClick={onCreateDraft}
            disabled={isCreatingDraft}
            startIcon={isCreatingDraft ? <CircularProgress size={14} color="inherit" /> : undefined}
            sx={{ width: { xs: '100%', sm: 'auto' } }}
            aria-label={t('programs.createDraftButton')}
          >
            {isCreatingDraft ? t('programs.createDraftButtonLoading') : t('programs.createDraftButton')}
          </Button>
        </Box>
      )}
    </Alert>
  );
};

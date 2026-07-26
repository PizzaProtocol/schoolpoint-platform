import { Box, Typography } from '@mui/material';
import { SectionCard } from '../../../shared/design-system';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { useProgramRoute } from '../context/ProgramRouteContext';

export const ProgramApprovalPage: React.FC = () => {
  const { t } = useTranslation();
  const { program } = useProgramRoute();

  if (!program) return null;

  return (
    <Box sx={{ width: '100%' }}>
      <SectionCard variant="default">
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>
          {t('education.programs.tabs.approval' as TranslationKeys)} — Coming soon
        </Typography>
      </SectionCard>
    </Box>
  );
};

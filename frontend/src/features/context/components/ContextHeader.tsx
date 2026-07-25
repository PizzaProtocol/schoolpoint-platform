import { Box, Typography, Divider } from '@mui/material';
import { useExecutionSchool } from '../../../shared/context/useContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { headerContainerSx, headerDividerSx, headerCaptionSx, headerSectionSx, selectedValueSx } from './contextStyles';

export const ContextHeader = () => {
  const { t } = useTranslation();
  const school = useExecutionSchool();

  if (!school) return null;

  return (
    <Box sx={headerContainerSx}>
      <Divider sx={headerDividerSx} />
      <Box sx={headerSectionSx}>
        <Typography variant="caption" sx={headerCaptionSx}>
          {t('context.school')}
        </Typography>
        <Typography variant="body2" sx={selectedValueSx}>
          {school.name}
        </Typography>
      </Box>
    </Box>
  );
};

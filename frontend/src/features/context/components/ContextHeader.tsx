import { Box, Typography, Divider } from '@mui/material';
import { useTenant, useSchool } from '../../../shared/context/useContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { headerContainerSx, headerDividerSx, headerCaptionSx, headerSectionSx, selectedValueSx } from './contextStyles';

interface ContextSection {
  label: string;
  value: string;
}

export const ContextHeader = () => {
  const { t } = useTranslation();
  const tenant = useTenant();
  const school = useSchool();

  if (!tenant && !school) return null;

  const sections = [
    tenant && { label: t('context.tenant'), value: tenant.name },
    school && { label: t('context.school'), value: school.name },
  ].filter((item): item is ContextSection => Boolean(item));

  return (
    <Box sx={headerContainerSx}>
      <Divider sx={headerDividerSx} />
      {sections.map((section) => (
        <Box key={section.label} sx={headerSectionSx}>
          <Typography variant="caption" sx={headerCaptionSx}>
            {section.label}
          </Typography>
          <Typography variant="body2" sx={selectedValueSx}>
            {section.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

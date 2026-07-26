import { Chip, type ChipProps } from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

interface VersionStatusChipProps {
  currentVersion?: number | null;
  publishedVersion?: number | null;
}

export const VersionStatusChip: React.FC<VersionStatusChipProps> = ({
  currentVersion,
  publishedVersion,
}) => {
  const { t } = useTranslation();

  if (currentVersion == null) return null;

  const isDraft = currentVersion !== publishedVersion;

  const chipProps: Partial<ChipProps> = isDraft
    ? {
        label: t('education.versionTable.statusDraft' as TranslationKeys),
        color: 'warning',
      }
    : {
        label: `v${currentVersion}`,
        color: 'success',
      };

  return (
    <Chip
      {...chipProps}
      size="small"
      variant="filled"
      sx={{ ml: 1, height: 20, '& .MuiChip-label': { fontSize: '0.65rem', px: 0.75 } }}
    />
  );
};

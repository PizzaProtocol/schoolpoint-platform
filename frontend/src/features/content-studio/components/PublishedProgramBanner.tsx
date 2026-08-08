import { Alert, Box, Button, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { useContentEditorService } from '../services/content-editor.service';

interface PublishedProgramBannerProps {
  /** id опубликованной программы, из которой создаётся рабочий контекст */
  programId: number;
}

/**
 * Информационный баннер Read Only режима:
 * опубликованная программа доступна только для просмотра.
 * Единственный способ внести изменения — нажать «Редактировать».
 */
export const PublishedProgramBanner: React.FC<PublishedProgramBannerProps> = ({ programId }) => {
  const { t } = useTranslation();
  const editor = useContentEditorService();

  return (
    <Alert
      severity="info"
      icon={<EditIcon />}
      sx={{ alignItems: 'center' }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ flex: 1, minWidth: 200 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('context.publishedProgramTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('context.publishedProgramMessage')}
          </Typography>
        </Box>
        <Button
          size="small"
          variant="contained"
          disabled={editor.isPreparing}
          onClick={() => void editor.startEditingProgram(programId)}
          sx={{ textTransform: 'none', flexShrink: 0 }}
        >
          {editor.isPreparing
            ? t('context.createWorkingDraftLoading')
            : t('context.createWorkingDraft')}
        </Button>
      </Box>
    </Alert>
  );
};

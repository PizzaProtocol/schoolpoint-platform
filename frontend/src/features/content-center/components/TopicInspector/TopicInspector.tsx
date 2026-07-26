import React from 'react';
import { Box, Button, Divider, Paper, Stack, Typography } from '@mui/material';
import { OpenInNew as OpenIcon, Edit as EditIcon, Add as AddIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { ROUTES, CONTENT_ROUTES } from '../../../../app/router/routes';
import { CoveragePanel } from './CoveragePanel';
import { QualityChecklist } from './QualityChecklist';
import type { TopicNode } from '../../types/content-center.types';

interface TopicInspectorProps {
  topic: TopicNode | null;
}

export const TopicInspector: React.FC<TopicInspectorProps> = ({ topic }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (!topic) {
    return (
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, minHeight: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.disabled">
          {t('contentCenter.topicInspector.empty' as TranslationKeys)}
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Box sx={{ p: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>{topic.name}</Typography>
        <Typography variant="caption" color="text.secondary">
          {t('contentCenter.topicInspector.breadcrumb' as TranslationKeys, { name: topic.name })}
        </Typography>
      </Box>

      <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <CoveragePanel topic={topic} />

        <Divider />

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
            {t('contentCenter.topicInspector.quickActions' as TranslationKeys)}
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Button size="small" variant="contained" startIcon={<OpenIcon />} onClick={() => navigate(`${CONTENT_ROUTES.topics}/${topic.id}`)}>
              {t('contentCenter.topicInspector.open' as TranslationKeys)}
            </Button>
            <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => navigate(`${CONTENT_ROUTES.topics}/${topic.id}/edit`)}>
              {t('contentCenter.topicInspector.edit' as TranslationKeys)}
            </Button>
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => navigate(`${CONTENT_ROUTES.lessons}/new`)}>
              {t('contentCenter.topicInspector.createLesson' as TranslationKeys)}
            </Button>
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => navigate(ROUTES.assessmentQuestions)}>
              {t('contentCenter.topicInspector.createTest' as TranslationKeys)}
            </Button>
          </Stack>
        </Box>

        <Divider />

        <QualityChecklist />

        <Divider />

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
            {t('contentCenter.topicInspector.recentMaterials' as TranslationKeys)}
          </Typography>
          <Stack spacing={1}>
            {topic.lessons > 0 && (
              <Box sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover' }}>
                <Typography variant="body2">{topic.lessons} lessons</Typography>
              </Box>
            )}
          </Stack>
        </Box>
      </Box>
    </Paper>
  );
};

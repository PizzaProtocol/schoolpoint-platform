import React from 'react';
import { Box, Button, Divider, Paper, Stack, Typography } from '@mui/material';
import { OpenInNew as OpenIcon, Edit as EditIcon, Add as AddIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ROUTES, CONTENT_ROUTES } from '../../../../app/router/routes';
import { CoveragePanel } from './CoveragePanel';
import { QualityChecklist } from './QualityChecklist';
import type { TopicNode } from '../../types/content-center.types';

interface TopicInspectorProps {
  topic: TopicNode | null;
}

const RECENT_LABELS = ['Введение в дроби', 'Сложение дробей', 'Вычитание дробей'];

export const TopicInspector: React.FC<TopicInspectorProps> = ({ topic }) => {
  const navigate = useNavigate();
  if (!topic) {
    return (
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, minHeight: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.disabled">Выберите тему в образовательной карте</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Box sx={{ p: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>{topic.name}</Typography>
        <Typography variant="caption" color="text.secondary">Тема · {topic.name}</Typography>
      </Box>

      <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <CoveragePanel topic={topic} />

        <Divider />

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
            Быстрые действия
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Button size="small" variant="contained" startIcon={<OpenIcon />} onClick={() => navigate(`${CONTENT_ROUTES.topics}/${topic?.id ?? ''}`)}>Открыть</Button>
            <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => navigate(`${CONTENT_ROUTES.topics}/${topic?.id ?? ''}/edit`)}>Редактировать</Button>
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => navigate(`${CONTENT_ROUTES.lessons}/new`)}>Создать урок</Button>
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => navigate(ROUTES.assessmentQuestions)}>Создать тест</Button>
          </Stack>
        </Box>

        <Divider />

        <QualityChecklist />

        <Divider />

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
            Последние материалы темы
          </Typography>
          <Stack spacing={1}>
            {RECENT_LABELS.map((label) => (
              <Box key={label} sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover' }}>
                <Typography variant="body2">{label}</Typography>
              </Box>
            ))}
          </Stack>
        </Box>
      </Box>
    </Paper>
  );
};

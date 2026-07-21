import React from 'react';
import { Box, Card, CardContent, Grid, Paper, Typography } from '@mui/material';
import {
  MenuBook as SubjectIcon,
  School as GraduationIcon,
  Folder as FolderIcon,
  Storage as DatabaseIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const CONTENT_CARDS = [
  {
    icon: <SubjectIcon sx={{ fontSize: 36 }} />,
    labelKey: 'dashboardAdmin.subjectsCard',
    descKey: 'dashboardAdmin.subjectsDesc',
    countKey: 'subjects',
    path: '/reference/subjects',
  },
  {
    icon: <GraduationIcon sx={{ fontSize: 36 }} />,
    labelKey: 'dashboardAdmin.gradeLevelsCard',
    descKey: 'dashboardAdmin.gradeLevelsDesc',
    countKey: 'gradeLevels',
    path: '/grade-levels',
  },
  {
    icon: <FolderIcon sx={{ fontSize: 36 }} />,
    labelKey: 'dashboardAdmin.topicsCard',
    descKey: 'dashboardAdmin.topicsDesc',
    countKey: 'topics',
    path: '/topics',
  },
  {
    icon: <DatabaseIcon sx={{ fontSize: 36 }} />,
    labelKey: 'dashboardAdmin.questionBanksCard',
    descKey: 'dashboardAdmin.questionBanksDesc',
    countKey: 'questionBanks',
    path: '/assessment/questions',
  },
];

export const ContentManagementSection: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 3, '&:last-child': { pb: 3 } }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          {t('dashboardAdmin.contentManagementTitle')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {t('dashboardAdmin.contentManagementDesc')}
        </Typography>
        <Grid container spacing={2}>
          {CONTENT_CARDS.map((card) => (
            <Grid item xs={12} sm={6} md={3} key={card.labelKey}>
              <Paper
                variant="outlined"
                sx={{
                  p: 2.5,
                  borderRadius: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                  height: '100%',
                  transition: 'box-shadow 0.2s, background-color 0.2s',
                  cursor: 'pointer',
                  '&:hover': { boxShadow: 2, backgroundColor: 'action.hover' },
                }}
                onClick={() => navigate(card.path)}
              >
                <Box sx={{ color: 'primary.main', lineHeight: 0 }}>{card.icon}</Box>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {t(card.labelKey as 'dashboardAdmin.subjectsCard')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                    {t(card.descKey as 'dashboardAdmin.subjectsDesc')}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 'auto' }}>
                  <Typography variant="button" sx={{ fontWeight: 700, color: 'primary.main' }}>
                    {t('dashboardAdmin.openButton')}
                  </Typography>
                </Box>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </CardContent>
    </Card>
  );
};

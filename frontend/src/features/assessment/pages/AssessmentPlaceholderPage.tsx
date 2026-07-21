import React from 'react';
import { Box, Card, CardContent, Grid, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import {
  School as TestingIcon,
  LibraryBooks as BankIcon,
  EditNote as BuilderIcon,
  Assignment as AssignmentIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../shared/design-system';

const MODULES = [
  { icon: <TestingIcon sx={{ fontSize: 40 }} />, labelKey: 'assessment.engine', descKey: 'assessment.engineDesc', path: null },
  { icon: <BankIcon sx={{ fontSize: 40 }} />, labelKey: 'assessment.bank', descKey: 'assessment.bankDesc', path: '/assessment/questions' },
  { icon: <BuilderIcon sx={{ fontSize: 40 }} />, labelKey: 'assessment.builder', descKey: 'assessment.builderDesc', path: null },
  { icon: <AssignmentIcon sx={{ fontSize: 40 }} />, labelKey: 'assessment.assignments', descKey: 'assessment.assignmentsDesc', path: null },
];

export const AssessmentPlaceholderPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader title={t('assessment.title')} subtitle={t('assessment.description')} />

      <Grid container spacing={2}>
        {MODULES.map((mod) => (
          <Grid item xs={12} sm={6} md={3} key={mod.labelKey}>
            <Card
              variant="outlined"
              onClick={mod.path ? () => navigate(mod.path!) : undefined}
              sx={{
                borderRadius: 2,
                opacity: mod.path ? 1 : 0.7,
                cursor: mod.path ? 'pointer' : 'default',
                transition: 'box-shadow 0.2s, transform 0.2s',
                '&:hover': mod.path ? { boxShadow: 3, transform: 'translateY(-2px)' } : {},
              }}
            >
              <CardContent sx={{ p: 3, textAlign: 'center' }}>
                <Box sx={{ color: 'primary.main', mb: 1.5, lineHeight: 0 }}>{mod.icon}</Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  {t(mod.labelKey as 'assessment.engine')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t(mod.descKey as 'assessment.engineDesc')}
                </Typography>
                <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 1 }}>
                  {mod.path ? '' : t('assessment.comingSoon')}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

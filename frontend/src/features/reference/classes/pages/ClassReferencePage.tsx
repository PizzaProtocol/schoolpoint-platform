import React, { useState } from 'react';
import { Box, Paper, Tab, Tabs } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../../shared/design-system';
import { GradeLevelTab } from '../components/GradeLevelTab';
import { ClassLetterTab } from '../components/ClassLetterTab';
import { ClassTemplateTab } from '../components/ClassTemplateTab';
import { SchoolClassesTab } from '../components/SchoolClassesTab';

const TAB_LABELS = ['classReference.gradeLevels', 'classReference.classLetters', 'classReference.classTemplates', 'classReference.schoolClasses'] as const;

interface TabPanelProps {
  children: React.ReactNode;
  value: number;
  index: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  return value === index ? <Box sx={{ pt: 2 }}>{children}</Box> : null;
}

export const ClassReferencePage: React.FC = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState(0);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('classReference.title')} subtitle={t('classReference.description')} />

      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}>
          {TAB_LABELS.map((label) => (
            <Tab key={label} label={t(label)} />
          ))}
        </Tabs>

        <Box sx={{ p: 2 }}>
          <TabPanel value={tab} index={0}><GradeLevelTab /></TabPanel>
          <TabPanel value={tab} index={1}><ClassLetterTab /></TabPanel>
          <TabPanel value={tab} index={2}><ClassTemplateTab /></TabPanel>
          <TabPanel value={tab} index={3}><SchoolClassesTab /></TabPanel>
        </Box>
      </Paper>
    </Box>
  );
};

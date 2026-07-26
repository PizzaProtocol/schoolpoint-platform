import React from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { SubjectNodeEl } from './SubjectNode';
import type { SubjectNode, TopicNode } from '../../types/content-center.types';

interface EducationalMapProps {
  subjects: SubjectNode[];
  selectedTopic: TopicNode | null;
  onSelectTopic: (t: TopicNode) => void;
}

export const EducationalMap: React.FC<EducationalMapProps> = ({ subjects, selectedTopic, onSelectTopic }) => {
  const { t } = useTranslation();

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>
        {t('contentCenter.educationalMap.title' as TranslationKeys)}
      </Typography>
      {subjects.map((s) => (
        <SubjectNodeEl key={s.id} subject={s} selectedTopic={selectedTopic} onSelectTopic={onSelectTopic} defaultExpanded={s.id === 'math'} />
      ))}
    </Box>
  );
};

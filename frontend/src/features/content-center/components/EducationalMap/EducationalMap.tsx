import React from 'react';
import { Box, Typography } from '@mui/material';
import { SubjectNodeEl } from './SubjectNode';
import type { SubjectNode, TopicNode } from '../../types/content-center.types';

interface EducationalMapProps {
  subjects: SubjectNode[];
  selectedTopic: TopicNode | null;
  onSelectTopic: (t: TopicNode) => void;
}

export const EducationalMap: React.FC<EducationalMapProps> = ({ subjects, selectedTopic, onSelectTopic }) => {
  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>Образовательная карта</Typography>
      {subjects.map((s) => (
        <SubjectNodeEl key={s.id} subject={s} selectedTopic={selectedTopic} onSelectTopic={onSelectTopic} defaultExpanded={s.id === 'math'} />
      ))}
    </Box>
  );
};

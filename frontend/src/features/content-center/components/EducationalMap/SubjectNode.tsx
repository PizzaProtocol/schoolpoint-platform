import React, { useState } from 'react';
import { Box, IconButton, Paper, Typography, LinearProgress, useTheme, alpha, type Theme } from '@mui/material';
import { ExpandMore, ChevronRight } from '@mui/icons-material';
import { SectionNodeEl } from './SectionNode';
import type { SubjectNode as SubjectNodeType, TopicNode as TopicNodeType } from '../../types/content-center.types';

function getColor(v: number, theme: Theme): string {
  if (v >= 80) return theme.palette.success.main;
  if (v >= 50) return theme.palette.warning.main;
  return theme.palette.error.main;
}

interface SubjectNodeProps {
  subject: SubjectNodeType;
  selectedTopic: TopicNodeType | null;
  onSelectTopic: (t: TopicNodeType) => void;
  defaultExpanded?: boolean;
}

export const SubjectNodeEl: React.FC<SubjectNodeProps> = ({ subject, selectedTopic, onSelectTopic, defaultExpanded = false }) => {
  const [open, setOpen] = useState(defaultExpanded);
  const theme = useTheme();
  const color = getColor(subject.coverage, theme);

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, mb: 1.5, overflow: 'hidden', borderColor: alpha(color, 0.2) }}>
      <Box onClick={() => setOpen(!open)} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 2, cursor: 'pointer', '&:hover': { bgcolor: alpha(color, 0.03) } }}>
        <IconButton size="small" sx={{ p: 0 }}>
          {open ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
        </IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{subject.name}</Typography>
          <LinearProgress variant="determinate" value={subject.coverage} sx={{ mt: 0.5, height: 5, borderRadius: 3, bgcolor: alpha(color, 0.1), '& .MuiLinearProgress-bar': { bgcolor: color } }} />
        </Box>
        <Typography variant="h6" sx={{ fontWeight: 700, color }}>{subject.coverage}%</Typography>
      </Box>
      {open && subject.sections.map((s) => (
        <SectionNodeEl key={s.id} section={s} selectedTopic={selectedTopic} onSelectTopic={onSelectTopic} defaultExpanded={defaultExpanded && s.id === 'alg'} />
      ))}
    </Paper>
  );
};

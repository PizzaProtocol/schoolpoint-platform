import React, { useState } from 'react';
import { Box, IconButton, Typography, LinearProgress, useTheme, alpha, type Theme } from '@mui/material';
import { ExpandMore, ChevronRight } from '@mui/icons-material';
import { TopicNode } from './TopicNode';
import type { SectionNode as SectionNodeType, TopicNode as TopicNodeType } from '../../types/content-center.types';

function getColor(v: number, theme: Theme): string {
  if (v >= 80) return theme.palette.success.main;
  if (v >= 50) return theme.palette.warning.main;
  return theme.palette.error.main;
}

interface SectionNodeProps {
  section: SectionNodeType;
  selectedTopic: TopicNodeType | null;
  onSelectTopic: (t: TopicNodeType) => void;
  defaultExpanded?: boolean;
}

export const SectionNodeEl: React.FC<SectionNodeProps> = ({ section, selectedTopic, onSelectTopic, defaultExpanded = false }) => {
  const [open, setOpen] = useState(defaultExpanded);
  const theme = useTheme();
  const color = getColor(section.coverage, theme);

  return (
    <Box sx={{ ml: 2, mb: 0.5 }}>
      <Box onClick={() => setOpen(!open)} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, py: 0.75, px: 1, borderRadius: 1, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}>
        <IconButton size="small" sx={{ p: 0 }}>
          {open ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
        </IconButton>
        <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>{section.name}</Typography>
        <Box sx={{ width: 80, mr: 1 }}>
          <LinearProgress variant="determinate" value={section.coverage} sx={{ height: 4, borderRadius: 2, bgcolor: alpha(color, 0.12), '& .MuiLinearProgress-bar': { bgcolor: color } }} />
        </Box>
        <Typography variant="caption" sx={{ fontWeight: 600, color, minWidth: 32, textAlign: 'right' }}>{section.coverage}%</Typography>
      </Box>
      {open && section.topics.map((t) => (
        <TopicNode key={t.id} topic={t} selected={selectedTopic?.id === t.id} onSelect={onSelectTopic} />
      ))}
    </Box>
  );
};

import React, { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import type { LearningContext } from '../types/learningContext';

interface BreadcrumbMaps {
  programs: Map<number, string>;
  curricula: Map<number, string>;
  topics: Map<number, string>;
  lessons: Map<number, string>;
}

interface LearningContextBreadcrumbsProps {
  context: LearningContext;
  programs: Array<{ id: number; title: string }> | undefined;
  curricula: Array<{ id: number; title: string }> | undefined;
  topics: Array<{ id: number; title: string }> | undefined;
  lessons: Array<{ id: number; title: string }> | undefined;
}

export const LearningContextBreadcrumbs: React.FC<LearningContextBreadcrumbsProps> = ({
  context,
  programs,
  curricula,
  topics,
  lessons,
}) => {
  const maps: BreadcrumbMaps = useMemo(
    () => ({
      programs: new Map(programs?.map((p) => [p.id, p.title]) ?? []),
      curricula: new Map(curricula?.map((c) => [c.id, c.title]) ?? []),
      topics: new Map(topics?.map((t) => [t.id, t.title]) ?? []),
      lessons: new Map(lessons?.map((l) => [l.id, l.title]) ?? []),
    }),
    [programs, curricula, topics, lessons],
  );

  const crumbs = [
    context.programId && maps.programs.get(context.programId),
    context.curriculumId && maps.curricula.get(context.curriculumId),
    context.topicId && maps.topics.get(context.topicId),
    context.lessonId && maps.lessons.get(context.lessonId),
  ].filter(Boolean);

  if (crumbs.length === 0) return null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', mb: 1 }}>
      {crumbs.map((crumb, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <Typography variant="caption" color="text.disabled" sx={{ mx: 0.25 }}>
              →
            </Typography>
          )}
          <Typography variant="caption" color={i === crumbs.length - 1 ? 'text.primary' : 'text.secondary'} sx={{ fontWeight: i === crumbs.length - 1 ? 600 : 400 }}>
            {crumb}
          </Typography>
        </React.Fragment>
      ))}
    </Box>
  );
};

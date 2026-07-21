import React, { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import type { LearningContext } from '../types/learningContext';
import type { CurriculumLookup, CurriculumGradeLookup, CurriculumGradeSubjectLookup, TopicLookup, SectionLookup, LessonLookup } from '../types/cascade';

interface BreadcrumbMaps {
  programs: Map<number, string>;
  curricula: Map<number, string>;
  curriculumGrades: Map<number, string>;
  curriculumGradeSubjects: Map<number, string>;
  topics: Map<number, string>;
  sections: Map<number, string>;
  lessons: Map<number, string>;
}

interface LearningContextBreadcrumbsProps {
  context: LearningContext;
  programs: Array<{ id: number; name: string }> | undefined;
  curricula: CurriculumLookup[] | undefined;
  curriculumGrades: CurriculumGradeLookup[] | undefined;
  curriculumGradeSubjects: CurriculumGradeSubjectLookup[] | undefined;
  topics: TopicLookup[] | undefined;
  sections: SectionLookup[] | undefined;
  lessons: LessonLookup[] | undefined;
}

export const LearningContextBreadcrumbs: React.FC<LearningContextBreadcrumbsProps> = ({
  context,
  programs,
  curricula,
  curriculumGrades,
  curriculumGradeSubjects,
  topics,
  sections,
  lessons,
}) => {
  const maps: BreadcrumbMaps = useMemo(
    () => ({
      programs: new Map(programs?.map((p) => [p.id, p.name]) ?? []),
      curricula: new Map(curricula?.map((c) => [c.id, c.name]) ?? []),
      curriculumGrades: new Map(curriculumGrades?.map((g) => [g.id, g.gradeLevelName]) ?? []),
      curriculumGradeSubjects: new Map(curriculumGradeSubjects?.map((s) => [s.id, s.subjectName]) ?? []),
      topics: new Map(topics?.map((t) => [t.id, t.name]) ?? []),
      sections: new Map(sections?.map((s) => [s.id, s.name]) ?? []),
      lessons: new Map(lessons?.map((l) => [l.id, l.name]) ?? []),
    }),
    [programs, curricula, curriculumGrades, curriculumGradeSubjects, topics, sections, lessons],
  );

  const crumbs = [
    context.programId && maps.programs.get(context.programId),
    context.curriculumId && maps.curricula.get(context.curriculumId),
    context.curriculumGradeId && maps.curriculumGrades.get(context.curriculumGradeId),
    context.curriculumGradeSubjectId && maps.curriculumGradeSubjects.get(context.curriculumGradeSubjectId),
    context.topicId && maps.topics.get(context.topicId),
    context.sectionId && maps.sections.get(context.sectionId),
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

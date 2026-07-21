import React from 'react';
import { Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Typography } from '@mui/material';
import { Clear as ClearIcon } from '@mui/icons-material';
import { useLearningHierarchy } from '../../../assessment/hooks/useLearningHierarchy';
import { LearningContextBreadcrumbs } from '../../../assessment/components/LearningContextBreadcrumbs';
import type { LearningContext } from '../../../assessment/types/learningContext';

interface QuestionContextSelectorProps {
  context: LearningContext;
  setProgram: (id: number) => void;
  setCurriculum: (id: number) => void;
  setCurriculumGrade: (id: number) => void;
  setCurriculumGradeSubject: (id: number) => void;
  setTopic: (id: number) => void;
  setSection: (id: number) => void;
  setLesson: (id: number) => void;
  clearContext: () => void;
}

const LEVELS: { key: keyof LearningContext; label: string; dependsOn?: keyof LearningContext }[] = [
  { key: 'programId', label: 'Программа' },
  { key: 'curriculumId', label: 'Учебный план', dependsOn: 'programId' },
  { key: 'curriculumGradeId', label: 'Класс', dependsOn: 'curriculumId' },
  { key: 'curriculumGradeSubjectId', label: 'Предмет', dependsOn: 'curriculumGradeId' },
  { key: 'topicId', label: 'Тема', dependsOn: 'curriculumGradeSubjectId' },
  { key: 'sectionId', label: 'Раздел', dependsOn: 'topicId' },
  { key: 'lessonId', label: 'Урок', dependsOn: 'sectionId' },
];

export const QuestionContextSelector: React.FC<QuestionContextSelectorProps> = ({
  context, setProgram, setCurriculum, setCurriculumGrade,
  setCurriculumGradeSubject, setTopic, setSection, setLesson, clearContext,
}) => {
  const { data, hierarchyLoading } = useLearningHierarchy(context);

  const optionsOf = (key: string) => {
    switch (key) {
      case 'programId': return data.programs.data?.content?.map((p: { id: number; name: string }) => ({ value: p.id, label: p.name })) ?? [];
      case 'curriculumId': return data.curricula.data?.map((c: { id: number; name: string }) => ({ value: c.id, label: c.name })) ?? [];
      case 'curriculumGradeId': return data.curriculumGrades.data?.map((g: { id: number; gradeLevelName: string }) => ({ value: g.id, label: g.gradeLevelName })) ?? [];
      case 'curriculumGradeSubjectId': return data.curriculumGradeSubjects.data?.map((s: { id: number; subjectName: string }) => ({ value: s.id, label: s.subjectName })) ?? [];
      case 'topicId': return data.topics.data?.map((t: { id: number; name: string }) => ({ value: t.id, label: t.name })) ?? [];
      case 'sectionId': return data.sections.data?.map((s: { id: number; name: string }) => ({ value: s.id, label: s.name })) ?? [];
      case 'lessonId': return data.lessons.data?.map((l: { id: number; name: string }) => ({ value: l.id, label: l.name })) ?? [];
      default: return [];
    }
  };

  const setterOf = (key: keyof LearningContext) => {
    const map: Record<keyof LearningContext, (id: number) => void> = {
      programId: setProgram, curriculumId: setCurriculum, curriculumGradeId: setCurriculumGrade,
      curriculumGradeSubjectId: setCurriculumGradeSubject, topicId: setTopic, sectionId: setSection, lessonId: setLesson,
    };
    return map[key];
  };

  const activeCount = Object.values(context).filter((v) => v !== undefined).length;

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '0.85rem' }}>
          Контекст учебной программы
        </Typography>
        {activeCount > 0 && (
          <Button size="small" startIcon={<ClearIcon fontSize="small" />} onClick={clearContext} sx={{ textTransform: 'none', color: 'text.secondary', fontSize: '0.75rem' }}>
            Очистить контекст
          </Button>
        )}
      </Box>

      <LearningContextBreadcrumbs
        context={context}
        programs={data.programs.data?.content}
        curricula={data.curricula.data}
        curriculumGrades={data.curriculumGrades.data}
        curriculumGradeSubjects={data.curriculumGradeSubjects.data}
        topics={data.topics.data}
        sections={data.sections.data}
        lessons={data.lessons.data}
      />

      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        {LEVELS.map((level) => {
          const isDisabled = level.dependsOn ? !context[level.dependsOn] : false;
          const selected = context[level.key];
          const options = optionsOf(level.key);
          const hasError = !isDisabled && level.dependsOn && context[level.dependsOn] !== undefined && options.length === 0 && !hierarchyLoading;

          const isLevelLoading = level.dependsOn && context[level.dependsOn] !== undefined && !context[level.key] && hierarchyLoading;

          if (hasError && context[level.dependsOn!] && !selected) {
            return (
              <FormControl key={level.key} size="small" sx={{ minWidth: 140, opacity: isDisabled ? 0.4 : 1 }}>
                <InputLabel>{level.label}</InputLabel>
                <Select value="" label={level.label} disabled>
                  <MenuItem value="">Нет данных</MenuItem>
                </Select>
              </FormControl>
            );
          }

          return (
            <FormControl key={level.key} size="small" sx={{ minWidth: 140, opacity: isDisabled ? 0.4 : 1 }}>
              <InputLabel>{level.label}</InputLabel>
              <Select
                value={selected ?? ''}
                label={level.label}
                disabled={isDisabled || isLevelLoading}
                onChange={(e) => {
                  const v = e.target.value ? Number(e.target.value) : undefined;
                  if (v) setterOf(level.key)(v);
                }}
              >
                <MenuItem value="">—</MenuItem>
                {options.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
          );
        })}
      </Box>
    </Paper>
  );
};

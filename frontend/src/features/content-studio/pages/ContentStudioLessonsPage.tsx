import { useEffect } from 'react';
import { Box, Typography, Alert, Button, Skeleton } from '@mui/material';
import { useAcademicContext, useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { useTopicContext } from '../topics/hooks/useTopics';
import { LessonSection } from '../lessons/components/LessonSection';
import { PublishedProgramBanner } from '../components/PublishedProgramBanner';
import { useContentStudioCrumb } from '../layout/ContentStudioLayout';

interface ContentStudioLessonsPageProps {
  /** Режим создания (маршрут /content/lessons/new, /content/exercises/new). */
  createMode?: boolean;
  /** Label финального breadcrumb в режиме создания (например «Новый урок»). */
  createLabel?: string;
}

export const ContentStudioLessonsPage: React.FC<ContentStudioLessonsPageProps> = ({
  createMode = false,
  createLabel,
}) => {
  const setCrumb = useContentStudioCrumb();
  const context = useTopicContext();
  const readOnly = useIsAcademicContextReadOnly();
  const { openDrawer } = useAcademicContextUIStore();

  // Breadcrumb «… › Уроки › Новый урок» в режиме создания.
  useEffect(() => {
    if (!createMode) return;
    setCrumb(createLabel ? { label: createLabel } : null);
    return () => setCrumb(null);
  }, [createMode, createLabel, setCrumb]);

  if (!context) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Выберите образовательную систему, программу, класс и предмет.
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('lessons')}>Выбрать контекст</Button>
      </Box>
    );
  }

  return <ContentLessonSection context={context} readOnly={readOnly} />;
};

interface ContentLessonSectionProps {
  context: NonNullable<ReturnType<typeof useTopicContext>>;
  readOnly: boolean;
}

const ContentLessonSection: React.FC<ContentLessonSectionProps> = ({ context, readOnly }) => {
  const ctx = useAcademicContext();
  const { data: programGradeSubjectId, isLoading: pgsLoading } = useProgramGradeSubjectId(
    context.programId,
    context.gradeId,
    context.subjectId,
  );

  if (pgsLoading) {
    return <Skeleton variant="rounded" height={200} />;
  }

  if (!programGradeSubjectId) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Не удалось определить структуру программы для выбранного класса.
      </Alert>
    );
  }

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {readOnly && ctx.programId != null && <PublishedProgramBanner programId={ctx.programId} />}
      <LessonSection context={context} readOnly={readOnly} />
    </Box>
  );
};

export default ContentStudioLessonsPage;
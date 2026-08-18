import { Box, Alert, Button, Skeleton, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useEffect } from 'react';
import { useTopicDetail, useTopicContext } from '../../topics/hooks/useTopics';
import { LessonSection } from '../components/LessonSection';
import { PublishedProgramBanner } from '../../components/PublishedProgramBanner';
import { contentTopicRoute } from '../../../../app/router/routes';
import { useContentStudioCrumb } from '../../layout/ContentStudioLayout';

/**
 * Список уроков текущей темы: /content/topics/:topicId/lessons.
 * Бэк-навигация Lesson Editor («←») и место, где живёт рабочий список уроков
 * темы без карточки темы. Тема зафиксирована (locked) — та же секция,
 * что и во вкладке «Уроки» детальной страницы темы.
 */
export const TopicLessonsPage: React.FC = () => {
  const context = useTopicContext();
  const { topicId } = useParams<{ topicId: string }>();
  const { openDrawer } = useAcademicContextUIStore();
  const id = topicId != null && !Number.isNaN(Number(topicId)) ? Number(topicId) : null;

  if (!context) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Для просмотра уроков выберите образовательную систему, программу, класс и предмет.
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('topics')}>Выбрать контекст</Button>
      </Box>
    );
  }

  if (id == null) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Некорректный идентификатор темы.
      </Alert>
    );
  }

  return <TopicLessonsContent context={context} topicId={id} />;
};

interface TopicLessonsContentProps {
  context: { programId: number; gradeId: number; subjectId: number };
  topicId: number;
}

const TopicLessonsContent: React.FC<TopicLessonsContentProps> = ({ context, topicId }) => {
  const readOnly = useIsAcademicContextReadOnly();
  const setCrumb = useContentStudioCrumb();
  const { data: topic, isLoading } = useTopicDetail(context, topicId);

  useEffect(() => {
    if (!topic) return;
    setCrumb({ label: topic.title, href: contentTopicRoute(topic.id) });
    return () => setCrumb(null);
  }, [topic, setCrumb]);

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {readOnly && <PublishedProgramBanner programId={context.programId} />}

      {isLoading ? (
        <Skeleton variant="rounded" height={220} />
      ) : !topic ? (
        <Alert severity="warning">Тема не найдена</Alert>
      ) : (
        <LessonSection
          context={context}
          readOnly={readOnly}
          defaultTopicId={topic.id}
          locked
          estimatedHours={topic.estimatedHours}
          topic={topic}
        />
      )}
    </Box>
  );
};

export default TopicLessonsPage;

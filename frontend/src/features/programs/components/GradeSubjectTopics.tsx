import { Box, CircularProgress, Alert, Button, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useTopics } from '../hooks/useTopics';
import { TopicNode } from './TopicNode';
import type { Topic } from '../types/Topic';

interface GradeSubjectTopicsProps {
  gradeSubjectId: number;
  expanded: boolean;
  onEditTopic: (topic: Topic) => void;
  onDeleteTopic: (id: number) => void;
  isDeletingTopic?: boolean;
}

export const GradeSubjectTopics: React.FC<GradeSubjectTopicsProps> = ({
  gradeSubjectId,
  expanded,
  onEditTopic,
  onDeleteTopic,
  isDeletingTopic,
}) => {
  const { t } = useTranslation();
  const { data: topics, isLoading, isError, refetch } = useTopics(expanded ? gradeSubjectId : null);

  if (!expanded) return null;

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
        <CircularProgress size={20} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert severity="error" sx={{ mx: 2, my: 1 }} action={
        <Button size="small" onClick={() => refetch()}>{t('common.retry')}</Button>
      }>
        {t('common.loadFailed')}
      </Alert>
    );
  }

  if (!topics?.length) {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1 }}>
        {t('education.topics.empty')}
      </Typography>
    );
  }

  return (
    <>
      {topics.map((topic) => (
        <TopicNode
          key={topic.id}
          topic={topic}
          onEdit={onEditTopic}
          onDelete={onDeleteTopic}
          isDeleting={isDeletingTopic}
        />
      ))}
    </>
  );
};

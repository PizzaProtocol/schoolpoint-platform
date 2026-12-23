import { useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { ArrowBack as ArrowBackIcon, Edit as EditIcon } from '@mui/icons-material';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import { formatDate } from '../../../../shared/utils/date-utils';
import { formatLessonsCount } from '../../../../shared/utils/formatters';
import { topicLessonsProgress } from '../utils/effectiveTarget';
import { TopicStatusActions } from './TopicStatusActions';
import type { Topic } from '../types/Topic';

interface TopicDetailHeaderProps {
  topic: Topic;
  readOnly?: boolean;
  defaultLessonsPerTopic?: number | null;
  /** Контекстное место темы: короткий трейл «Математика · 6 класс». */
  context?: string;
  onEdit?: () => void;
  onDelete: (topic: Topic) => void;
  onPublish: (id: number) => void;
  onArchive: (id: number) => void;
  onRestore: (id: number) => void;
}

/**
 * Верхняя панель (Topic Summary): компактная, остаётся при скролле (sticky).
 * Отвечает только на вопрос «Что это за сущность?»: навигация, название,
 * статус, версия и дата изменения. Статистика (уроки, упражнения, время)
 * живёт в рабочих секциях страницы — в Header её не дублируют.
 * Длинное описание обрезается на 2 строках с мягким fade-out и кнопкой
 * «Показать полностью» — не раздувает высоту панели.
 */
export const TopicDetailHeader: React.FC<TopicDetailHeaderProps> = ({
  topic,
  readOnly = false,
  defaultLessonsPerTopic,
  context,
  onEdit,
  onDelete,
  onPublish,
  onArchive,
  onRestore,
}) => {
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [descriptionOverflows, setDescriptionOverflows] = useState(false);
  const descriptionRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    setDescriptionOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [topic.description]);

  const updated = topic.updatedAt ? `Изменено ${formatDate(topic.updatedAt)}` : null;
  const targetLabel = topic.targetLessonsCount != null
    ? formatLessonsCount(topic.targetLessonsCount)
    : 'по умолчанию';
  const progress = topic.lessonCount != null
    ? topicLessonsProgress(topic, defaultLessonsPerTopic)
    : null;

  return (
    <Box
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        bgcolor: 'background.default',
        py: 0.5,
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <Button
          component={Link}
          to={CONTENT_ROUTES.topics}
          startIcon={<ArrowBackIcon sx={{ fontSize: 17 }} />}
          sx={{ textTransform: 'none', color: 'text.secondary', px: 0, mx: -1, minHeight: 28 }}
        >
          Все темы
        </Button>
        {context && (
          <Typography
            variant="caption"
            component="span"
            color="text.secondary"
            sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}
          >
            {context}
          </Typography>
        )}
        <Box sx={{ flex: 1 }} />
        {!readOnly && onEdit && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<EditIcon sx={{ fontSize: 17 }} />}
            onClick={onEdit}
            sx={{ textTransform: 'none' }}
          >
            Редактировать
          </Button>
        )}
        {!readOnly && (
          <TopicStatusActions
            status={topic.status}
            hasLessons={(topic as { lessonCount?: number }).lessonCount != null && (topic as { lessonCount?: number }).lessonCount! > 0}
            onPublish={() => onPublish(topic.id)}
            onArchive={() => onArchive(topic.id)}
            onRestore={() => onRestore(topic.id)}
            onDelete={() => onDelete(topic)}
          />
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: 0.25 }}>
        <Typography
          variant="h5"
          component="h1"
          sx={{ fontWeight: 700, lineHeight: 1.15, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {topic.title}
        </Typography>
        {updated && (
          <Typography
            variant="caption"
            component="span"
            color="text.secondary"
            sx={{ whiteSpace: 'nowrap', fontWeight: 500 }}
          >
            {updated}
          </Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: 0.5 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
          Целевое количество уроков: {targetLabel}
        </Typography>
        {progress && (
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
            Наполнение: {progress.label}
          </Typography>
        )}
      </Box>

      {topic.description && (
        <Box sx={{ mt: 0.25 }}>
          <Typography
            ref={descriptionRef}
            variant="body2"
            color="text.secondary"
            sx={{
              lineHeight: 1.45,
              ...(descriptionExpanded
                ? {}
                : {
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    maskImage: 'linear-gradient(to bottom, black 0%, black 72%, transparent 100%)',
                    WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 72%, transparent 100%)',
                  }),
            }}
          >
            {topic.description}
          </Typography>
          {descriptionOverflows && (
            <Button
              size="small"
              onClick={() => setDescriptionExpanded((v) => !v)}
              sx={{ px: 0, mx: -1, mt: 0.25, textTransform: 'none', color: 'text.secondary', fontWeight: 500, minHeight: 24 }}
            >
              {descriptionExpanded ? 'Скрыть' : 'Показать полностью'}
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
};

export default TopicDetailHeader;
import { useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { ArrowBack as ArrowBackIcon, EditNote as EditNoteIcon } from '@mui/icons-material';
import { contentTopicRoute, contentLessonEditRoute } from '../../../../app/router/routes';
import { ContentLifecycleStatus } from '../../lifecycle/ContentLifecycleStatus';
import { ContentLifecycleActions } from '../../lifecycle/ContentLifecycleActions';
import { formatDate } from '../../../../shared/utils/date-utils';
import type { ContentViewModel } from '../../lifecycle/types';
import type { Lesson } from '../types/Lesson';

interface LessonDetailHeaderProps {
  lesson: Lesson;
  readOnly?: boolean;
  model: ContentViewModel;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Верхняя панель (Lesson Summary): компактная, sticky. Идентифицирует урок
 * в составе темы: статус/версия — по родительской теме (ADR-014), поэтому
 * здесь статус отображается по родительской теме, а CTA «Публикация» — в
 * нижнем футере страницы. Статистика (активности, время) в Header не дублируется.
 * Длинное описание обрезается на 2 строках с мягким fade-out.
 */
export const LessonDetailHeader: React.FC<LessonDetailHeaderProps> = ({
  lesson,
  readOnly = false,
  model,
  onEdit,
  onDelete,
}) => {
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [descriptionOverflows, setDescriptionOverflows] = useState(false);
  const descriptionRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    setDescriptionOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [lesson.description]);

  const updated = lesson.updatedAt ? `Изменено ${formatDate(lesson.updatedAt)}` : null;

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
          to={contentTopicRoute(lesson.topicId)}
          startIcon={<ArrowBackIcon sx={{ fontSize: 17 }} />}
          sx={{ textTransform: 'none', color: 'text.secondary', px: 0, mx: -1, minHeight: 28 }}
        >
          {lesson.topicTitle || 'Тема'}
        </Button>
        {lesson.topicId != null && (
          <Typography variant="caption" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>
            {lesson.code ? `Урок ${lesson.code}` : `Урок №${lesson.sortOrder}`}
          </Typography>
        )}
        <Box sx={{ flex: 1 }} />
        <Button
          component={Link}
          to={contentLessonEditRoute(lesson.topicId, lesson.id)}
          startIcon={<EditNoteIcon sx={{ fontSize: 17 }} />}
          sx={{ textTransform: 'none', color: 'text.secondary', px: 1, minHeight: 28 }}
        >
          Редактор урока
        </Button>
        {!readOnly && <ContentLifecycleActions model={model} onEdit={onEdit} onDelete={onDelete} />}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: 0.25 }}>
        <Typography
          variant="h5"
          component="h1"
          sx={{ fontWeight: 700, lineHeight: 1.15, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {lesson.title ?? 'Без названия'}
        </Typography>
        <ContentLifecycleStatus model={model} />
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

      {lesson.description && (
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
            {lesson.description}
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

export default LessonDetailHeader;
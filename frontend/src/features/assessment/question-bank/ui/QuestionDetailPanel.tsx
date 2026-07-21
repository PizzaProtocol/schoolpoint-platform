import React from 'react';
import { Box, Button, Chip, Divider, Typography } from '@mui/material';
import { DifficultyDots } from '../../shared/ui/DifficultyDots';
import { TypeIcon } from '../../shared/ui/TypeIcon';
import { DetailPanelSkeleton } from '../../shared/ui/LoadingSkeleton';
import { EmptyState } from '../../shared/ui/EmptyState';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import type { Question } from '../../shared/model';

interface QuestionDetailPanelProps {
  question: Question | null;
  isLoading: boolean;
  onEdit: () => void;
  onView: (q: Question) => void;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Черновик', color: '#9e9e9e' },
  IN_REVIEW: { label: 'На проверке', color: '#ff9800' },
  PUBLISHED: { label: 'Опубликовано', color: '#4caf50' },
  ARCHIVED: { label: 'Архив', color: '#f44336' },
};

export const QuestionDetailPanel: React.FC<QuestionDetailPanelProps> = ({ question, isLoading, onEdit, onView }) => {
  const formatDate = useFormatDate();

  if (isLoading) return <DetailPanelSkeleton />;
  if (!question) return <EmptyState title="Выберите вопрос" description="Кликните на вопрос в списке, чтобы увидеть его детали." />;

  const v = question.currentVersion;
  const st = STATUS_LABELS[v.status] ?? { label: v.status, color: '#9e9e9e' };

  return (
    <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
      {/* Header */}
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <Chip size="small" label={st.label}
            sx={{ borderRadius: 1, height: 22, fontSize: '0.65rem', fontWeight: 700, bgcolor: st.color, color: '#fff' }} />
          <Typography variant="caption" color="text.secondary">v{v.versionNumber}</Typography>
        </Box>
        <Typography variant="h6" sx={{ fontWeight: 600, wordBreak: 'break-word', mb: 0.5 }}>{v.title}</Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <TypeIcon type={v.questionType} size={16} />
          <DifficultyDots level={v.difficultyLevel} size={8} />
          <Typography variant="caption" color="text.secondary">{v.points} балл(а)</Typography>
        </Box>
      </Box>

      <Divider />

      {/* Question text */}
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, color: 'text.secondary' }}>
        {v.questionText}
      </Typography>

      {/* Options */}
      {v.options.length > 0 && (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', mb: 0.75, display: 'block' }}>
            Варианты ответов
          </Typography>
          {v.options.slice(0, 6).map((opt, i) => (
            <Box key={opt.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.4 }}>
              <Typography variant="body2" sx={{
                width: 20, fontWeight: 600, color: opt.correct ? 'success.main' : 'text.disabled',
              }}>
                {String.fromCharCode(65 + i)}.
              </Typography>
              <Typography variant="body2" sx={{ flex: 1, color: opt.correct ? 'success.main' : 'text.primary' }}>
                {opt.text}
              </Typography>
              {opt.correct && <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 700 }}>✓</Typography>}
            </Box>
          ))}
          {v.options.length > 6 && (
            <Typography variant="caption" color="text.disabled">+{v.options.length - 6} ещё</Typography>
          )}
        </Box>
      )}

      {/* Explanation */}
      {v.explanation && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover' }}>
          <Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary' }}>
            Пояснение
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{v.explanation}</Typography>
        </Box>
      )}

      {/* Tags */}
      {v.tags.length > 0 && (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          {v.tags.map((tag) => (
            <Chip key={tag.id} size="small" label={tag.name} variant="outlined" sx={{ borderRadius: 1, height: 20, fontSize: '0.65rem' }} />
          ))}
        </Box>
      )}

      {/* Metadata */}
      <Box sx={{ mt: 'auto', pt: 1 }}>
        <Divider sx={{ mb: 1.5 }} />
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
          <Box>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Создан</Typography>
            <Typography variant="caption" color="text.secondary">{formatDate(question.createdAt)}</Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Изменён</Typography>
            <Typography variant="caption" color="text.secondary">{formatDate(question.updatedAt)}</Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Автор</Typography>
            <Typography variant="caption" color="text.secondary">#{question.createdBy}</Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Версия</Typography>
            <Typography variant="caption" color="text.secondary">#{v.version}</Typography>
          </Box>
        </Box>
      </Box>

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: 1, pt: 1 }}>
        <Button size="small" variant="outlined" onClick={() => onView(question)} sx={{ flex: 1, textTransform: 'none' }}>
          Просмотр
        </Button>
        {v.status === 'DRAFT' && (
          <Button size="small" variant="contained" onClick={onEdit} sx={{ flex: 1, textTransform: 'none' }}>
            Редактировать
          </Button>
        )}
      </Box>
    </Box>
  );
};

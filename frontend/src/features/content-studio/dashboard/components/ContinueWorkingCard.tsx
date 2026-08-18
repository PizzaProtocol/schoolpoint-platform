import React from 'react';
import { Box, Paper, Typography, alpha, Chip, LinearProgress } from '@mui/material';
import { Topic as TopicIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { contentTopicRoute } from '../../../../app/router/routes';
import { formatDateTime } from '../../../../shared/utils/date-utils';
import { buildTopicContentViewModel } from '../../topics/lifecycle';
import type { Topic } from '../../topics/types/Topic';

interface ContinueWorkingCardProps {
  items: Topic[];
}

const BADGE_COLOR: Record<string, string> = {
  warning: '#ED6C02',
  success: '#2E7D32',
  default: '#757575',
};

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/**
 * «Продолжить работу»: реальные темы текущего контекста (не архив), отсортированные
 * по updatedAt с backend. Прогресс — готовность к публикации из доменного чеклиста
 * жизненного цикла; счётчики уроков/активностей агрегирует backend.
 */
export const ContinueWorkingCard: React.FC<ContinueWorkingCardProps> = ({ items }) => {
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Продолжить работу</Typography>
        <Typography variant="body2" color="text.secondary">Пока нет контента для продолжения.</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2 }}>Продолжить работу</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {items.map((topic) => {
          const lifecycle = buildTopicContentViewModel(topic);
          const badgeColor = BADGE_COLOR[lifecycle.badge.color];
          const readiness = lifecycle.readiness;

          return (
            <Box
              key={topic.id}
              sx={{
                display: 'flex', flexDirection: 'column', gap: 1,
                p: 1.5, borderRadius: 1.5,
                border: '1px solid', borderColor: 'divider',
                transition: 'all 150ms ease',
                cursor: 'pointer',
                '&:hover': {
                  borderColor: 'primary.main',
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.04),
                },
              }}
              onClick={() => navigate(contentTopicRoute(topic.id))}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ color: 'primary.main', display: 'flex' }}>
                  <TopicIcon fontSize="small" />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {topic.title}
                  </Typography>
                </Box>
                <Chip
                  label={lifecycle.badge.label}
                  size="small"
                  sx={{ height: 20, fontSize: '0.65rem', color: badgeColor, borderColor: badgeColor, bgcolor: alpha(badgeColor, 0.08), fontWeight: 600 }}
                  variant="outlined"
                />
              </Box>

              {readiness.total > 0 && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500, fontSize: '0.65rem' }}>
                    Готовность к публикации
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LinearProgress
                      variant="determinate"
                      value={readiness.percent ?? 0}
                      sx={{
                        flex: 1, height: 4, borderRadius: 2,
                        bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
                        '& .MuiLinearProgress-bar': { borderRadius: 2 },
                      }}
                    />
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, minWidth: 32, textAlign: 'right' }}>
                      {readiness.percent != null ? `${readiness.percent}%` : `${readiness.done} из ${readiness.total}`}
                    </Typography>
                  </Box>
                </Box>
              )}

              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="text.secondary">
                  {topic.lessonCount != null ? `${topic.lessonCount} ${plural(topic.lessonCount, 'урок', 'урока', 'уроков')} · ` : ''}
                  {topic.activityCount != null ? `${topic.activityCount} ${plural(topic.activityCount, 'активность', 'активности', 'активностей')}` : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatDateTime(topic.updatedAt)}
                </Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
};
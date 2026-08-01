import React from 'react';
import { Box, Paper, Typography, Button, alpha, Chip, LinearProgress } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';
import { School as LessonIcon, Topic as TopicIcon, Quiz as TestIcon, AutoAwesome as AiIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';

interface ContinueWorkingItem {
  id: number;
  title: string;
  type: 'lesson' | 'topic' | 'test';
  updatedAt: string;
  progress: number;
  status: 'draft' | 'review' | 'approved' | 'published';
  exercisesCount: number;
  exercisesTotal: number;
  testCount: number;
}

interface ContinueWorkingCardProps {
  items: ContinueWorkingItem[];
}

const TYPE_CONFIG: Record<ContinueWorkingItem['type'], {
  icon: SvgIconComponent;
  label: string;
  path: string;
}> = {
  lesson: { icon: LessonIcon, label: 'Урок', path: CONTENT_ROUTES.lessons },
  topic: { icon: TopicIcon, label: 'Тема', path: CONTENT_ROUTES.topics },
  test: { icon: TestIcon, label: 'Тест', path: CONTENT_ROUTES.tests },
};

const STATUS_COLORS = { warning: '#ED6C02', info: '#0288D1', success: '#2E7D32' } as const;

const STATUS_CONFIG: Record<ContinueWorkingItem['status'], { label: string; color: string }> = {
  draft: { label: 'Черновик', color: STATUS_COLORS.warning },
  review: { label: 'На проверке', color: STATUS_COLORS.info },
  approved: { label: 'Одобрен', color: STATUS_COLORS.success },
  published: { label: 'Опубликован', color: STATUS_COLORS.success },
};

export const ContinueWorkingCard: React.FC<ContinueWorkingCardProps> = ({ items }) => {
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Продолжить работу</Typography>
        <Typography variant="body2" color="text.secondary">Нет недавних материалов</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2 }}>Продолжить работу</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {items.map((item) => {
          const config = TYPE_CONFIG[item.type];
          const status = STATUS_CONFIG[item.status];
          const itemPath = `${config.path}/${item.id}`;
          const Icon = config.icon;
          const progressPercent = Math.round(item.progress * 100);

          return (
            <Box
              key={`${item.type}-${item.id}`}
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
              onClick={() => navigate(itemPath)}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ color: 'primary.main', display: 'flex' }}>
                  <Icon fontSize="small" />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.title}
                  </Typography>
                </Box>
                <Chip label={status.label} size="small" sx={{ height: 20, fontSize: '0.65rem', color: status.color, borderColor: status.color, bgcolor: alpha(status.color, 0.08), fontWeight: 600 }} variant="outlined" />
                <Button
                  size="small"
                  variant="outlined"
                  sx={{ minWidth: 70, flexShrink: 0, height: 28 }}
                  onClick={(e) => { e.stopPropagation(); navigate(itemPath); }}
                >
                  Открыть
                </Button>
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500, fontSize: '0.65rem' }}>
                  Готовность контента
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <LinearProgress
                    variant="determinate"
                    value={progressPercent}
                    sx={{
                      flex: 1, height: 4, borderRadius: 2,
                      bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
                      '& .MuiLinearProgress-bar': { borderRadius: 2 },
                    }}
                  />
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, minWidth: 32, textAlign: 'right' }}>
                    {progressPercent}%
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="text.secondary">
                  {item.exercisesCount}/{item.exercisesTotal} упражнений · {item.testCount} тест{item.testCount !== 1 ? 'ов' : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {item.updatedAt}
                </Typography>
              </Box>

              <Box
                sx={{ display: 'flex', gap: 0.5 }}
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="small"
                  variant="text"
                  sx={{ minWidth: 0, px: 1, fontSize: '0.7rem', color: 'primary.main', gap: 0.25 }}
                  onClick={() => navigate(`${itemPath}?ai=generate_exercises`)}
                >
                  <AiIcon sx={{ fontSize: 14 }} /> Дополнить AI
                </Button>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
};

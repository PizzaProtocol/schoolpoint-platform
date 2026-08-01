import React from 'react';
import { Box, Paper, Typography, Button, Chip } from '@mui/material';
import { School as LessonIcon, Topic as TopicIcon, Quiz as TestIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';

interface ChangeEvent {
  id: number;
  entityType: 'lesson' | 'topic' | 'test';
  entityName: string;
  action: string;
  userName: string;
  timestamp: string;
  status: 'draft' | 'review' | 'approved' | 'published' | 'rejected';
  dateGroup: 'today' | 'yesterday' | 'earlier';
}

interface RecentChangesTimelineProps {
  events: ChangeEvent[];
}

const TYPE_ICON = { lesson: LessonIcon, topic: TopicIcon, test: TestIcon };
const ROUTE_MAP = { lesson: CONTENT_ROUTES.lessons, topic: CONTENT_ROUTES.topics, test: CONTENT_ROUTES.tests };

const STATUS_BADGE: Record<ChangeEvent['status'], { label: string; color: string; bg: string }> = {
  draft: { label: 'Черновик', color: '#ED6C02', bg: 'rgba(237, 108, 2, 0.08)' },
  review: { label: 'На проверке', color: '#0288D1', bg: 'rgba(2, 136, 209, 0.08)' },
  approved: { label: 'Одобрен', color: '#2E7D32', bg: 'rgba(46, 125, 50, 0.08)' },
  published: { label: 'Опубликован', color: '#2E7D32', bg: 'rgba(46, 125, 50, 0.08)' },
  rejected: { label: 'Отклонён', color: '#D32F2F', bg: 'rgba(211, 47, 47, 0.08)' },
};

const DATE_GROUP_LABELS: Record<string, string> = {
  today: 'Сегодня',
  yesterday: 'Вчера',
  earlier: 'Ранее',
};

export const RecentChangesTimeline: React.FC<RecentChangesTimelineProps> = ({ events }) => {
  const navigate = useNavigate();

  const grouped = events.reduce<Record<string, ChangeEvent[]>>((acc, event) => {
    (acc[event.dateGroup] ??= []).push(event);
    return acc;
  }, {});

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Последние изменения</Typography>
      {events.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Нет изменений</Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {Object.entries(grouped).map(([groupKey, groupEvents]) => (
            <Box key={groupKey}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', fontSize: '0.6rem', letterSpacing: '0.05em', mb: 0.5, display: 'block' }}>
                {DATE_GROUP_LABELS[groupKey] ?? groupKey}
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                {groupEvents.map((event) => {
                  const Icon = TYPE_ICON[event.entityType];
                  const badge = STATUS_BADGE[event.status];
                  return (
                    <Box
                      key={event.id}
                      sx={{
                        display: 'flex', alignItems: 'center', gap: 1.25, p: 0.75, borderRadius: 1,
                        cursor: 'pointer', transition: 'background-color 150ms ease',
                        '&:hover': { bgcolor: 'action.hover' },
                      }}
                      onClick={() => navigate(`${ROUTE_MAP[event.entityType]}/${event.id}`)}
                    >
                      <Box sx={{ color: 'primary.main', display: 'flex' }}>
                        <Icon fontSize="small" />
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {event.entityName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {event.action} · {event.userName} · {event.timestamp}
                        </Typography>
                      </Box>
                      <Chip
                        label={badge.label}
                        size="small"
                        sx={{
                          height: 18, fontSize: '0.6rem', fontWeight: 700,
                          color: badge.color, bgcolor: badge.bg, border: 'none',
                          flexShrink: 0,
                        }}
                        variant="outlined"
                      />
                    </Box>
                  );
                })}
              </Box>
            </Box>
          ))}
        </Box>
      )}
      <Button
        size="small"
        variant="text"
        sx={{ mt: 1, fontSize: '0.75rem' }}
        onClick={() => navigate(CONTENT_ROUTES.history)}
      >
        Все изменения →
      </Button>
    </Paper>
  );
};

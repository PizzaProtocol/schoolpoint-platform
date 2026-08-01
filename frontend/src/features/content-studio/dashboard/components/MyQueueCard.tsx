import React from 'react';
import { Box, Paper, Typography, Button } from '@mui/material';
import {
  HourglassEmpty as PendingIcon,
  RateReview as ReviewIcon,
  RocketLaunch as PublishIcon,
  AdminPanelSettings as AdminIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';

type UserRole = 'content_manager' | 'reviewer' | 'publisher' | 'content_admin';

interface QueueItem {
  id: number;
  title: string;
  type: 'lesson' | 'topic' | 'test';
  sentAt: string;
  reviewer?: string;
  submitter?: string;
}

interface MyQueueCardProps {
  role: UserRole;
  items: QueueItem[];
}

const ROLE_CONFIG: Record<UserRole, { title: string; icon: React.ReactNode; empty: string; route: string }> = {
  content_manager: {
    title: 'Ожидают согласования',
    icon: <PendingIcon sx={{ fontSize: 18 }} />,
    empty: 'Нет ожидающих согласования',
    route: CONTENT_ROUTES.suggestions,
  },
  reviewer: {
    title: 'Назначенные ревью',
    icon: <ReviewIcon sx={{ fontSize: 18 }} />,
    empty: 'Нет назначенных ревью',
    route: CONTENT_ROUTES.review,
  },
  publisher: {
    title: 'Готово к публикации',
    icon: <PublishIcon sx={{ fontSize: 18 }} />,
    empty: 'Нет готового к публикации',
    route: CONTENT_ROUTES.published,
  },
  content_admin: {
    title: 'Требует действия',
    icon: <AdminIcon sx={{ fontSize: 18 }} />,
    empty: 'Нет требующих действия',
    route: CONTENT_ROUTES.review,
  },
};

export const MyQueueCard: React.FC<MyQueueCardProps> = ({ role, items }) => {
  const navigate = useNavigate();
  const config = ROLE_CONFIG[role];

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Box sx={{ color: 'primary.main', display: 'flex' }}>{config.icon}</Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{config.title}</Typography>
      </Box>

      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">{config.empty}</Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {items.map((item) => (
            <Box
              key={item.id}
              sx={{
                display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: 1,
                cursor: 'pointer', transition: 'background-color 150ms ease',
                '&:hover': { bgcolor: 'action.hover' },
              }}
              onClick={() => navigate(`${CONTENT_ROUTES[item.type === 'test' ? 'tests' : item.type === 'lesson' ? 'lessons' : 'topics']}/${item.id}`)}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.title}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {item.submitter ? `${item.submitter} · ` : ''}{item.sentAt}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>
      )}

      <Button
        size="small"
        variant="text"
        sx={{ mt: 1, fontSize: '0.75rem' }}
        onClick={() => navigate(config.route)}
      >
        Вся очередь →
      </Button>
    </Paper>
  );
};

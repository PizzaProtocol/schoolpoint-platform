import React from 'react';
import { Box, Paper, Typography, Button } from '@mui/material';
import { School as LessonIcon, Topic as TopicIcon, Quiz as TestIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';

interface DraftItem {
  id: number;
  title: string;
  type: 'lesson' | 'topic' | 'test';
  updatedAt: string;
}

interface DraftsCardProps {
  items: DraftItem[];
}

const TYPE_ICON = { lesson: LessonIcon, topic: TopicIcon, test: TestIcon };

export const DraftsCard: React.FC<DraftsCardProps> = ({ items }) => {
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Черновики</Typography>
        <Typography variant="body2" color="text.secondary">Нет черновиков</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Черновики</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        {items.map((item) => {
          const Icon = TYPE_ICON[item.type];
          return (
            <Box
              key={item.id}
              sx={{
                display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: 1,
                cursor: 'pointer', transition: 'background-color 150ms ease',
                '&:hover': { bgcolor: 'action.hover' },
              }}
              onClick={() => navigate(`${CONTENT_ROUTES[item.type === 'test' ? 'tests' : item.type === 'lesson' ? 'lessons' : 'topics']}/${item.id}`)}
            >
              <Box sx={{ color: 'warning.main', display: 'flex' }}>
                <Icon fontSize="small" />
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.title}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                {item.updatedAt}
              </Typography>
            </Box>
          );
        })}
      </Box>
      <Button
        size="small"
        variant="text"
        sx={{ mt: 1, fontSize: '0.75rem' }}
        onClick={() => navigate(CONTENT_ROUTES.drafts)}
      >
        Все черновики →
      </Button>
    </Paper>
  );
};

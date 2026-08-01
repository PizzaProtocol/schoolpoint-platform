import React from 'react';
import { Box, Paper, Typography, Chip, alpha, Badge } from '@mui/material';
import {
  CheckCircleOutline as TaskIcon,
  AutoAwesome as AiIcon,
  WarningAmber as WarningIcon,
  Flag as FlagIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

interface TaskItem {
  id: number;
  title: string;
  action: string;
  priority: 'high' | 'medium' | 'low';
  source: string;
  route: string;
}

interface MyTasksCardProps {
  tasks: TaskItem[];
}

const PRIORITY_CONFIG: Record<TaskItem['priority'], { color: string; bg: string }> = {
  high: { color: 'error.main', bg: 'error.main' },
  medium: { color: 'warning.main', bg: 'warning.main' },
  low: { color: 'text.disabled', bg: 'text.disabled' },
};

export const MyTasksCard: React.FC<MyTasksCardProps> = ({ tasks }) => {
  const navigate = useNavigate();

  if (tasks.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Мои задачи</Typography>
        <Typography variant="body2" color="text.secondary">Нет задач</Typography>
      </Paper>
    );
  }

  const highCount = tasks.filter((t) => t.priority === 'high').length;
  const hasHigh = highCount > 0;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.5,
        borderRadius: 2,
        borderLeft: hasHigh ? '4px solid' : '1px solid',
        borderLeftColor: hasHigh ? 'error.main' : 'divider',
        bgcolor: (theme) => alpha(theme.palette.background.paper, 1),
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <FlagIcon sx={{ fontSize: 18, color: hasHigh ? 'error.main' : 'primary.main' }} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700, flex: 1 }}>Мои задачи</Typography>
        {hasHigh && (
          <Badge
            badgeContent={highCount}
            color="error"
            sx={{ '& .MuiBadge-badge': { fontSize: '0.65rem', height: 18, minWidth: 18 } }}
          />
        )}
        <Typography variant="caption" color="text.secondary">
          {tasks.length} {tasks.length === 1 ? 'задача' : 'задачи'}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        {tasks.map((task) => {
          const priority = PRIORITY_CONFIG[task.priority];
          const isHigh = task.priority === 'high';

          return (
            <Box
              key={task.id}
              sx={{
                display: 'flex', alignItems: 'flex-start', gap: 1.5,
                p: 1.25, borderRadius: 1.5,
                cursor: 'pointer', transition: 'all 150ms ease',
                borderLeft: isHigh ? '3px solid' : '3px solid transparent',
                borderLeftColor: isHigh ? 'error.main' : 'transparent',
                bgcolor: isHigh ? (theme) => alpha(theme.palette.error.main, 0.03) : 'transparent',
                '&:hover': {
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.05),
                  borderLeftColor: isHigh ? 'error.main' : 'primary.main',
                },
              }}
              onClick={() => navigate(task.route)}
            >
              <Box sx={{ color: task.source === 'ai' ? 'primary.main' : priority.color, display: 'flex', mt: 0.25 }}>
                {task.source === 'ai' ? <AiIcon sx={{ fontSize: 18 }} /> : <TaskIcon sx={{ fontSize: 18 }} />}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: isHigh ? 600 : 500, lineHeight: 1.3 }}>
                  {task.title}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.5, mt: 0.25 }}>
                  {task.source === 'ai' && (
                    <Chip
                      icon={<AiIcon sx={{ fontSize: 10 }} />}
                      label="AI"
                      size="small"
                      sx={{
                        height: 16, fontSize: '0.55rem', fontWeight: 600,
                        color: 'primary.main', bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
                        border: 'none',
                        '& .MuiChip-icon': { fontSize: 10, ml: 0.25 },
                      }}
                      variant="outlined"
                    />
                  )}
                  {task.priority === 'high' && (
                    <Chip
                      icon={<WarningIcon sx={{ fontSize: 10 }} />}
                      label="Высокий приоритет"
                      size="small"
                      sx={{
                        height: 16, fontSize: '0.55rem', fontWeight: 600,
                        color: 'error.main', bgcolor: (theme) => alpha(theme.palette.error.main, 0.08),
                        border: 'none',
                        '& .MuiChip-icon': { fontSize: 10, ml: 0.25 },
                      }}
                      variant="outlined"
                    />
                  )}
                </Box>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
};

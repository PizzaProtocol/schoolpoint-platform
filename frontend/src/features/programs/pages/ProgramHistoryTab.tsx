import { useMemo } from 'react';
import {
  Box, Paper, Typography, Timeline, TimelineItem, TimelineSeparator,
  TimelineDot, TimelineConnector, TimelineContent,
} from '@mui/material';
import {
  History as HistoryIcon, Add as CreateIcon, Edit as EditIcon,
  Publish as PublishIcon, Archive as ArchiveIcon, RestorePage as RestoreIcon,
} from '@mui/icons-material';
import { useProgramRouteResolved } from '../context/ProgramRouteContext';
import { useProgram } from '../hooks/usePrograms';

const EVENT_ICONS: Record<string, React.ReactNode> = {
  PROGRAM_CREATED: <CreateIcon fontSize="small" />,
  PROGRAM_UPDATED: <EditIcon fontSize="small" />,
  PROGRAM_PUBLISHED: <PublishIcon fontSize="small" />,
  PROGRAM_ARCHIVED: <ArchiveIcon fontSize="small" />,
  PROGRAM_RESTORED: <RestoreIcon fontSize="small" />,
};

const EVENT_COLORS: Record<string, 'success' | 'warning' | 'info' | 'error' | 'primary' | 'grey'> = {
  PROGRAM_CREATED: 'success',
  PROGRAM_UPDATED: 'info',
  PROGRAM_PUBLISHED: 'primary',
  PROGRAM_ARCHIVED: 'warning',
  PROGRAM_RESTORED: 'success',
};

const EVENT_LABELS: Record<string, string> = {
  PROGRAM_CREATED: 'Создана',
  PROGRAM_UPDATED: 'Обновлена',
  PROGRAM_PUBLISHED: 'Опубликована',
  PROGRAM_ARCHIVED: 'Архивирована',
  PROGRAM_RESTORED: 'Восстановлена',
};

export const ProgramHistoryTab: React.FC = () => {
  const { programId, program } = useProgramRouteResolved();
  const { data: current } = useProgram(programId);

  const events = useMemo(() => {
    const items: { date: string; type: string; label: string }[] = [];
    if (current?.createdAt) {
      items.push({ date: current.createdAt, type: 'PROGRAM_CREATED', label: 'Программа создана' });
    }
    if (current?.updatedAt && current.updatedAt !== current?.createdAt) {
      items.push({ date: current.updatedAt, type: 'PROGRAM_UPDATED', label: 'Программа обновлена' });
    }
    if (current?.publishedVersion) {
      items.push({ date: current.updatedAt, type: 'PROGRAM_PUBLISHED', label: `Опубликована версия ${current.publishedVersion}` });
    }
    if (current?.status === 'ARCHIVED') {
      items.push({ date: current.updatedAt, type: 'PROGRAM_ARCHIVED', label: 'Программа архивирована' });
    }
    return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [current]);

  if (events.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Paper sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
          <HistoryIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
            История изменений
          </Typography>
          <Typography variant="body2" color="text.secondary">
            История пока пуста
          </Typography>
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
          История изменений
        </Typography>
        <Box sx={{ position: 'relative', pl: 3 }}>
          {events.map((event, idx) => (
            <Box key={idx} sx={{ display: 'flex', gap: 2, pb: idx < events.length - 1 ? 2.5 : 0, position: 'relative' }}>
              <Box sx={{
                width: 32, height: 32, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                bgcolor: `${EVENT_COLORS[event.type] || 'grey'}.main`,
                color: '#fff', flexShrink: 0, zIndex: 1,
              }}>
                {EVENT_ICONS[event.type] || <EditIcon fontSize="small" />}
              </Box>
              {idx < events.length - 1 && (
                <Box sx={{
                  position: 'absolute', left: 14, top: 32, bottom: 0, width: 2,
                  bgcolor: 'divider',
                }} />
              )}
              <Box sx={{ flex: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {EVENT_LABELS[event.type] || event.type}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {event.label}
                </Typography>
                <br />
                <Typography variant="caption" color="text.disabled">
                  {new Date(event.date).toLocaleString('ru-RU')}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Paper>
    </Box>
  );
};

export default ProgramHistoryTab;

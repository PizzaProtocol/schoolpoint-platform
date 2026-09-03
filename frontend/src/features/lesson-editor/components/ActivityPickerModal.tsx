import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  CircularProgress,
  Alert,
  Typography,
  Chip,
  InputAdornment,
  TextField,
} from '@mui/material';
import { Search as SearchIcon, Quiz as QuizIcon } from '@mui/icons-material';
import { useActivities } from '../../content-studio/activities/hooks/useActivities';
import { ACTIVITY_TYPE_LABELS, DIFFICULTY_LABELS } from '../../content-studio/activities/constants/activityLabels';
import type { Activity } from '../../content-studio/activities/types/Activity';

interface ActivityPickerModalProps {
  open: boolean;
  lessonId: number;
  onClose: () => void;
  onSelect: (activity: Activity) => void;
}

/**
 * Modal for selecting an existing activity to reference on the lesson canvas.
 * Loads activities for the given lesson and displays them in a selectable list.
 */
export function ActivityPickerModal({ open, lessonId, onClose, onSelect }: ActivityPickerModalProps): ReactNode {
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = useActivities(lessonId, { search: search || undefined, enabled: open });

  const activities = data ?? [];

  const handleSelect = useCallback(
    (activity: Activity) => {
      onSelect(activity);
      setSearch('');
    },
    [onSelect],
  );

  const handleClose = useCallback(() => {
    setSearch('');
    onClose();
  }, [onClose]);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: { borderRadius: 2 },
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        <QuizIcon color="primary" />
        <Typography variant="h6" component="span">
          Выберите активность
        </Typography>
      </DialogTitle>

      <Box sx={{ px: 3, pb: 1 }}>
        <TextField
          size="small"
          fullWidth
          placeholder="Поиск активности..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
      </Box>

      <DialogContent sx={{ pt: 1, px: 0 }}>
        {isLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={32} />
          </Box>
        )}

        {error && (
          <Alert severity="error" sx={{ mx: 3, mb: 1 }}>
            Ошибка загрузки активностей
          </Alert>
        )}

        {!isLoading && !error && activities.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 4, px: 3 }}>
            <Typography variant="body2" color="text.secondary">
              {search ? 'Активности не найдены' : 'В уроке пока нет активностей'}
            </Typography>
          </Box>
        )}

        {!isLoading && !error && activities.length > 0 && (
          <List sx={{ px: 2 }}>
            {activities.map((activity) => (
              <ListItemButton
                key={activity.id}
                onClick={() => handleSelect(activity)}
                sx={{
                  borderRadius: 1,
                  mb: 0.5,
                  border: '1px solid',
                  borderColor: 'divider',
                  '&:hover': {
                    borderColor: 'primary.main',
                    bgcolor: 'action.hover',
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 40 }}>
                  <QuizIcon fontSize="small" color="action" />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {activity.title}
                      </Typography>
                      <Chip
                        label={ACTIVITY_TYPE_LABELS[activity.activityType] ?? activity.activityType}
                        size="small"
                        sx={{ height: 20, fontSize: '0.7rem' }}
                      />
                      {activity.difficulty != null && (
                        <Chip
                          label={DIFFICULTY_LABELS[activity.difficulty] ?? activity.difficulty}
                          size="small"
                          variant="outlined"
                          sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                      )}
                    </Box>
                  }
                  secondary={`${activity.questionCount} вопросов · ${activity.basePoints ?? 0} баллов`}
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} color="inherit">
          Отмена
        </Button>
      </DialogActions>
    </Dialog>
  );
}

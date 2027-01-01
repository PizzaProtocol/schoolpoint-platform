import type { ReactNode } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import { YouTubeUrlField } from '@/features/lesson-editor/blocks/youtube/YouTubeUrlField';
import type { YoutubeBlockData } from '../../../questions/types/Question';

export interface QuestionYouTubeAddDialogProps {
  open: boolean;
  onClose: () => void;
  onAdd: (data: YoutubeBlockData) => void;
}

/**
 * Modal for adding a YouTube block to the linear question content flow.
 * Uses the shared YT-4 URL input + async `/api/youtube/verify` pipeline.
 * EMBED_DISABLED still inserts a block with `embeddable: false` (placeholder)
 * so the author can replace the link from the inline settings.
 */
export function QuestionYouTubeAddDialog({
  open,
  onClose,
  onAdd,
}: QuestionYouTubeAddDialogProps): ReactNode {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Добавить видео</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
          Вставьте ссылку на видео YouTube (watch, shorts или youtu.be).
        </Typography>
        <YouTubeUrlField
          autoFocus
          buttonLabel="Добавить"
          onResolved={(data) => {
            onAdd(data);
            onClose();
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>
          Отмена
        </Button>
      </DialogActions>
    </Dialog>
  );
}

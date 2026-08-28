import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { TaskCanvasViewport } from './TaskCanvasViewport';
import { QuestionCard } from './QuestionCard';
import { useTaskEditorContext } from './TaskEditorContext';

export function TaskEditor(): ReactNode {
  const { previewMode } = useTaskEditorContext();

  return (
    <Box
      data-preview-mode={previewMode || undefined}
      sx={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {previewMode ? (
        <Box
          sx={{
            flex: 1,
            overflowY: 'auto',
            px: { xs: 2, sm: 3 },
            py: 3,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <Box sx={{ width: '100%', maxWidth: 720 }}>
            <QuestionCard />
          </Box>
        </Box>
      ) : (
        <TaskCanvasViewport />
      )}
    </Box>
  );
}

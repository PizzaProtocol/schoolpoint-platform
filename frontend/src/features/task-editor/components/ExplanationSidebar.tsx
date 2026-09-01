import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { useTaskEditorDocument, useTaskEditorStore } from '../model/editorStore';
import { useTaskEditorContext } from './TaskEditorContext';
import { ExplanationEditor } from './ExplanationEditor';

export function ExplanationSidebar(): ReactNode {
  const { readOnly } = useTaskEditorContext();
  const doc = useTaskEditorDocument();
  const setExplanation = useTaskEditorStore((s) => s.setExplanation);

  return (
    <Box
      sx={{
        width: 420,
        minWidth: 400,
        maxWidth: 440,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        borderLeft: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography
          variant="caption"
          sx={{
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            color: 'text.secondary',
            fontWeight: 600,
          }}
        >
          Объяснение
        </Typography>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <ExplanationEditor
          value={doc.explanation}
          onChange={setExplanation}
          readOnly={readOnly}
        />
      </Box>
    </Box>
  );
}

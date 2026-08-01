import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import { useEditorStore } from '../stores/editorStore';
import type { QuestionOption } from '../../shared/model';
import { getRenderer, registerRenderer } from './renders/registry';
import { SingleChoiceRenderer } from './renders/SingleChoiceRenderer';

// Register default renderers
registerRenderer(SingleChoiceRenderer);

interface AnswersTabProps {
  options: QuestionOption[];
  onOptionsChange: (options: QuestionOption[]) => void;
  error?: string | null;
}

export const AnswersTab: React.FC<AnswersTabProps> = ({ options, onOptionsChange, error }) => {
  const questionType = useEditorStore((s) => s.questionType);
  const renderer = (() => { try { return getRenderer(questionType); } catch { return null; } })();

  if (!renderer) {
    return (
      <Box sx={{ py: 4, textAlign: 'center' }}>
        <Typography variant="body2" color="text.disabled">
          Answer options are not used for {questionType} questions.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Options</Typography>
        <Button size="small" onClick={() => onOptionsChange([...options, ...renderer.defaultOptions().map((o, i) => ({ ...o, id: crypto.randomUUID(), orderNumber: options.length + i + 1 }))])}>
          + Add option
        </Button>
      </Box>

      <renderer.component
        options={options}
        onChange={onOptionsChange}
        readonly={false}
      />

      {error && <Typography variant="caption" color="error">{error}</Typography>}
    </Box>
  );
};

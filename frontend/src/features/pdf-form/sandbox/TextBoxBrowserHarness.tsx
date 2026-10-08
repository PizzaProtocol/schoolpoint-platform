/**
 * DEV-ONLY browser harness for TEXT_BOX instant-create + resize verification.
 *
 * Renders the REAL production components (InteractivePdfCard,
 * InteractiveImageCard) with network fully mocked at the Playwright layer
 * (see e2e/textbox-instant-create.spec.ts). Never shipped to prod: the route
 * is registered only when import.meta.env.DEV is true.
 */
import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { InteractivePdfCard } from '../../lesson-editor/blocks/question-reference/InteractivePdfCard';
import { InteractiveImageCard } from '../../lesson-editor/blocks/question-reference/InteractiveImageCard';
import type { QuestionReferenceBlock } from '../../lesson-editor/model/types';
import { BLOCK_VERSION } from '../../lesson-editor/model/types';

const noop = (): void => {};

export function TextBoxBrowserHarness(): React.JSX.Element {
  const pdfBlock = useMemo<QuestionReferenceBlock>(
    () => ({
      id: 'harness-pdf-block',
      version: BLOCK_VERSION,
      position: { x: 0, y: 0 },
      type: 'QUESTION_REFERENCE',
      data: { activityId: 1, questionId: 'q-harness-pdf' },
    }),
    [],
  );
  const imageBlock = useMemo<QuestionReferenceBlock>(
    () => ({
      id: 'harness-image-block',
      version: BLOCK_VERSION,
      position: { x: 0, y: 0 },
      type: 'QUESTION_REFERENCE',
      data: { activityId: 2, questionId: 'q-harness-image' },
    }),
    [],
  );
  return (
    <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 4, bgcolor: '#0f172a', minHeight: '100vh' }}>
      <Typography variant="h6" sx={{ color: '#f8fafc' }}>
        TEXT_BOX browser harness (DEV only)
      </Typography>
      <Box data-testid="harness-pdf-card">
        <InteractivePdfCard
          block={pdfBlock}
          exerciseId={7}
          collapsed={false}
          pinned
          onToggleCollapsed={noop}
          onTogglePinned={noop}
        />
      </Box>
      <Box data-testid="harness-image-card">
        <InteractiveImageCard
          block={imageBlock}
          exerciseId={7}
          collapsed={false}
          pinned
          onToggleCollapsed={noop}
          onTogglePinned={noop}
        />
      </Box>
    </Box>
  );
}

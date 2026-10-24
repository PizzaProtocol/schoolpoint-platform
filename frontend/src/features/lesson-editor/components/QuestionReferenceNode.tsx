import { memo, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { QuestionReferenceBlock } from '../model/types';
import { QuestionReferenceCard } from '../blocks/question-reference/QuestionReferenceBlock';
import { LessonEditorContext } from './LessonEditorContext';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { useQuestion } from '../../content-studio/questions/hooks/useQuestions';
import { usePdfCardStateOptional } from './PdfCardStateContext';

/**
 * Canvas QUESTION_REFERENCE node — thin React Flow container.
 * Fetches block via useEditorBlock, delegates rendering to QuestionReferenceCard.
 * No API calls here — all data fetching happens in QuestionReferenceCard.
 */

function QuestionReferenceNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'question_reference' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as QuestionReferenceBlock | undefined;
  const storeReadOnly = useEditorReadOnly();
  // The editor context carries the authoritative read-only state (it is
  // computed during render from `lesson.status`); the store flag is set in an
  // effect and therefore lags by one render. The context wins inside the
  // editor — the node's affordances must follow the CURRENT lesson state
  // (an archived lesson hides the delete button immediately).
  const lessonEditorCtx = useContext(LessonEditorContext);
  const readOnly = lessonEditorCtx ? lessonEditorCtx.readOnly || storeReadOnly : storeReadOnly;
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const [hovered, setHovered] = useState(false);
  const { data: question } = useQuestion(block?.data.questionId ?? null);
  const pdfState = usePdfCardStateOptional(block?.id ?? '');
  const selected = blockId != null && selectedBlockIds.includes(blockId);

  if (block == null || block.type !== 'QUESTION_REFERENCE') return null;

  const version = question?.currentVersion ?? question?.publishedVersion;
  const isInteractivePdf = version?.questionType === 'INTERACTIVE_PDF' && question?.exerciseId != null;
  const isInteractiveImage = version?.questionType === 'INTERACTIVE_IMAGE' && question?.exerciseId != null;
  const isSentenceBuilder = version?.questionType === 'SENTENCE_BUILDER';

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  // Interactive PDF: node must NOT render InteractivePdfCard. Only anchor logic.
  // Ensures collapsed pinned state does not spawn second card (single source = InteractivePdfOverlayLayer).
  if (isInteractivePdf) {
    const pinned = pdfState?.pinned ?? false;
    if (pinned) {
      // Pinned: no UI on canvas — minimal hidden placeholder keeps ReactFlow node identity but renders no card
      return (
        <Box
          data-block-id={block.id}
          data-canvas-block="question-reference"
          data-interactive-pdf-anchor={block.id}
          sx={{ width: 2, height: 2, opacity: 0, pointerEvents: 'none', overflow: 'hidden' }}
        />
      );
    }
    // Unpinned: invisible anchor only — overlay computes position and portals card to interactive-pdf-overlay
    return (
      <Box
        data-block-id={block.id}
        data-canvas-block="question-reference"
        data-interactive-pdf-anchor={block.id}
        sx={{ minWidth: 260, maxWidth: 420, minHeight: 32, pointerEvents: 'none' }}
      />
    );
  }

  // Interactive Image (Phase 9 M4): same anchor pattern, own anchor attribute.
  if (isInteractiveImage) {
    const pinned = pdfState?.pinned ?? false;
    if (pinned) {
      return (
        <Box
          data-block-id={block.id}
          data-canvas-block="question-reference"
          data-interactive-image-anchor={block.id}
          sx={{ width: 2, height: 2, opacity: 0, pointerEvents: 'none', overflow: 'hidden' }}
        />
      );
    }
    return (
      <Box
        data-block-id={block.id}
        data-canvas-block="question-reference"
        data-interactive-image-anchor={block.id}
        sx={{ minWidth: 260, maxWidth: 420, minHeight: 32, pointerEvents: 'none' }}
      />
    );
  }

  // SENTENCE_BUILDER pinned: same pattern as PDF — card lives in dedicated pinned area outside ReactFlow, centered y:24
  // Drag is blocked because visible card is outside canvas; hidden placeholder keeps node identity.
  if (isSentenceBuilder) {
    const pinned = pdfState?.pinned ?? false;
    if (pinned) {
      return (
        <Box
          data-block-id={block.id}
          data-canvas-block="question-reference"
          data-sentence-builder-anchor={block.id}
          sx={{ width: 2, height: 2, opacity: 0, pointerEvents: 'none', overflow: 'hidden' }}
        />
      );
    }
  }

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="question-reference"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      sx={{
        position: 'relative',
        borderRadius: 1,
        outline: '1px solid',
        outlineColor: selected ? theme.palette.primary.main : hovered ? idleHoverOutline : 'transparent',
        outlineOffset: 2,
        cursor: tool === 'select' && !temporaryPan ? 'grab' : 'default',
        transition: 'outline-color 120ms ease',
        '& .block-delete-button': { opacity: hovered ? 1 : undefined },
      }}
    >
      <QuestionReferenceCard block={block} />
      {!readOnly && (
        <Tooltip title="Удалить">
          <IconButton
            className="block-delete-button"
            size="small"
            aria-label="Удалить"
            onPointerDownCapture={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              useEditorStore.getState().deleteBlock(block.id);
            }}
            sx={{
              position: 'absolute',
              top: -12,
              right: -12,
              zIndex: 2,
              p: 0.4,
              borderRadius: '50%',
              opacity: 0,
              transition: 'opacity 120ms',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              '&:focus-visible': { opacity: 1 },
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
}

export const QuestionReferenceNode = memo(QuestionReferenceNodeInner);

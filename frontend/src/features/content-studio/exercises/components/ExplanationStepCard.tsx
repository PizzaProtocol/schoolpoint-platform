import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  TextField,
  Tooltip,
  Typography,
  Divider,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  DragIndicator as DragHandleIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  Functions as FormulaIcon,
  Notes as NotesIcon,
} from '@mui/icons-material';
import { ExplanationTextBlock, ExplanationMathBlock, type ExplanationBlock } from './ExplanationBlocks';
import { parseExplanation } from '../../../task-editor/components/parseExplanation';
import { type ExplanationStep } from './explanationSteps';

interface ExplanationStepCardProps {
  step: ExplanationStep;
  index: number;
  total: number;
  onChange: (step: ExplanationStep) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
  readOnly?: boolean;
  /** Generation counter from parent — used to isolate editors across question loads. */
  generation: number;
}

export interface ExplanationStepCardHandle {
  /** Commit any pending formula edits in the step's blocks. */
  commitPendingEdits: () => Promise<void>;
}

// Type for block component refs (both text and math blocks)
type BlockComponentRef = {
  commit?: () => void;
  cancel?: () => void;
  focus?: () => void;
};

// Parse step content into blocks using the shared parseExplanation logic
// This handles all 4 math delimiter formats: $$...$$, $...$, \[...\], \(...\)
function parseToBlocks(content: string): ExplanationBlock[] {
  const segments = parseExplanation(content);
  const blocks: ExplanationBlock[] = [];

  for (const seg of segments) {
    if (seg.type === 'text') {
      const text = seg.content.trim();
      if (text.length > 0) {
        blocks.push({ id: crypto.randomUUID(), kind: 'text', text: seg.content, display: false });
      }
    } else {
      blocks.push({ id: crypto.randomUUID(), kind: 'formula', text: seg.content, display: seg.display });
    }
  }

  // If no blocks found, create a single text block
  if (blocks.length === 0) {
    blocks.push({ id: crypto.randomUUID(), kind: 'text', text: content, display: false });
  }

  return blocks;
}

// Convert blocks back to content string for storage
function serializeBlocks(blocks: ExplanationBlock[]): string {
  return blocks
    .filter((block) => block.text.trim().length > 0)
    .map((block) => {
      if (block.kind === 'text') return block.text;
      return block.display ? `$$${block.text}$$` : `$${block.text}$`;
    })
    .join('\n');
}

export const ExplanationStepCard = forwardRef<ExplanationStepCardHandle, ExplanationStepCardProps>(
  function ExplanationStepCard({ step, index, total, onChange, onMove, readOnly = false, generation }, ref) {
  // Refs to internal block components for committing pending edits
  const blockRefs = useRef<Map<string, BlockComponentRef>>(new Map());
  
  // Store the blocks in local state so we can manage them
  const [blocks, setBlocks] = useState<ExplanationBlock[]>(() => parseToBlocks(step.content));

  // Keep blockRefs in sync
  useEffect(() => {
    // Clean up refs for removed blocks
    const currentIds = new Set(blocks.map(b => b.id));
    blockRefs.current.forEach((_, id) => {
      if (!currentIds.has(id)) {
        blockRefs.current.delete(id);
      }
    });
  }, [blocks]);

  // Capture generation at mount — this editor instance belongs to this generation
  // Use useRef to NOT update on re-renders (generation prop changes only on key change)
  const instanceGenRef = useRef(generation);
  useImperativeHandle(ref, () => ({
    commitPendingEdits: async () => {
      // Generation guard BEFORE await: ignore commit from stale question generation
      if (instanceGenRef.current !== generation) return;

      // Snapshot current block refs
      const blocksToCommit = Array.from(blockRefs.current.values()).filter(Boolean);
      for (const blockRef of blocksToCommit) {
        blockRef.commit?.();
      }

      // Generation guard AFTER await: abort if generation changed during commit
      if (instanceGenRef.current !== generation) return;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const handleBlockChange = useCallback((blockId: string, text: string) => {
    if (instanceGenRef.current !== generation) return;
    setBlocks(prev => {
      const newBlocks = prev.map(b => b.id === blockId ? { ...b, text } : b);
      // Update step content
      onChange({ ...step, content: serializeBlocks(newBlocks) });
      return newBlocks;
    });
  }, [step, onChange, generation]);

  const handleBlockRemove = useCallback((blockId: string) => {
    if (instanceGenRef.current !== generation) return;
    setBlocks(prev => {
      const newBlocks = prev.filter(b => b.id !== blockId);
      onChange({ ...step, content: serializeBlocks(newBlocks) });
      return newBlocks;
    });
  }, [step, onChange, generation]);

  const handleBlockMove = useCallback((blockId: string, dir: -1 | 1) => {
    if (instanceGenRef.current !== generation) return;
    setBlocks(prev => {
      const from = prev.findIndex(b => b.id === blockId);
      if (from < 0) return prev;
      const to = from + dir;
      if (to < 0 || to >= prev.length) return prev;
      const newBlocks = [...prev];
      const [moved] = newBlocks.splice(from, 1);
      newBlocks.splice(to, 0, moved);
      onChange({ ...step, content: serializeBlocks(newBlocks) });
      return newBlocks;
    });
  }, [step, onChange, generation]);

  const handleAddBlock = useCallback((kind: 'text' | 'formula') => {
    if (instanceGenRef.current !== generation) return;
    const newBlock: ExplanationBlock = {
      id: crypto.randomUUID(),
      kind,
      text: '',
      display: kind === 'formula',
    };
    setBlocks(prev => {
      const newBlocks = [...prev, newBlock];
      onChange({ ...step, content: serializeBlocks(newBlocks) });
      return newBlocks;
    });
    // Auto-focus the new block
    setTimeout(() => {
      const newBlockRef = blockRefs.current.get(newBlock.id);
      if (newBlockRef && 'focus' in newBlockRef) {
        (newBlockRef as { focus?: () => void }).focus?.();
      }
    }, 0);
  }, [step, onChange, generation]);

  const isFirst = index === 0;
  const isLast = index === total - 1;

  return (
    <Box
      sx={{
        border: `1px solid rgba(255,255,255,0.08)`,
        borderRadius: 2,
        bgcolor: '#161B22',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Step Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1.5,
          py: 1,
          bgcolor: '#0D0E12',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <Typography variant="body2" sx={{ fontWeight: 700, color: '#F8FAFC', minWidth: 28 }}>
          Шаг
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <TextField
            size="small"
            value={step.number}
            onChange={(e) => onChange({ ...step, number: e.target.value, numberMode: 'MANUAL' })}
            disabled={readOnly}
            sx={{
              minWidth: 60,
              '& .MuiInputBase-root': {
                bgcolor: '#0D0E12',
                borderRadius: 1,
              },
              '& input': {
                color: '#F8FAFC',
                fontSize: '0.85rem',
                textAlign: 'center',
                py: 0,
              },
            }}
            inputProps={{ 'aria-label': 'Номер шага' }}
          />
        </Box>

        <Box sx={{ flex: 1 }} />

        {/* Drag handle + move buttons + delete */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
          <Tooltip title="Перетащить" arrow placement="top">
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                cursor: 'grab',
                color: '#64748B',
                p: 0.5,
                '&:hover': { color: '#F8FAFC' },
              }}
            >
              <DragHandleIcon sx={{ fontSize: 18 }} />
            </Box>
          </Tooltip>

          <Tooltip title="Переместить выше" arrow placement="top">
            <IconButton
              size="small"
              onClick={() => onMove(step.id, -1)}
              disabled={isFirst || readOnly}
              sx={{ p: 0.25 }}
            >
              <ArrowUpIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title="Переместить ниже" arrow placement="top">
            <IconButton
              size="small"
              onClick={() => onMove(step.id, 1)}
              disabled={isLast || readOnly}
              sx={{ p: 0.25 }}
            >
              <ArrowDownIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title="Удалить шаг" arrow placement="top">
            <IconButton
              size="small"
              onClick={() => onChange({ ...step, content: '' })}  // Signal parent to remove
              disabled={readOnly}
              sx={{ p: 0.25, color: '#F87171' }}
            >
              <DeleteIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Step Content - Block List */}
      <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {blocks.length === 0 ? (
          <Box
            sx={{
              border: '1px dashed rgba(255,255,255,0.15)',
              borderRadius: 1,
              px: 2,
              py: 3,
              textAlign: 'center',
              color: '#64748B',
            }}
          >
            <Typography variant="body2" sx={{ color: '#94A3B8' }}>
              Блоков нет. Нажмите «+ Текст» или «+ Формула», чтобы добавить содержимое.
            </Typography>
          </Box>
        ) : (
          blocks.map((block, blockIndex) => {
            // Store ref for commit
            const setBlockRef = (el: BlockComponentRef | null) => {
              if (el) {
                blockRefs.current.set(block.id, el);
              } else {
                blockRefs.current.delete(block.id);
              }
            };

            if (block.kind === 'text') {
              return (
                <ExplanationTextBlock
                  key={block.id}
                  ref={setBlockRef}
                  block={block}
                  index={blockIndex}
                  total={blocks.length}
                  onUpdateText={handleBlockChange}
                  onRemove={handleBlockRemove}
                  onMove={handleBlockMove}
                  readOnly={readOnly}
                />
              );
            }

            // Formula block
            return (
              <ExplanationMathBlock
                key={block.id}
                ref={setBlockRef}
                block={block}
                index={blockIndex}
                total={blocks.length}
                onUpdateText={handleBlockChange}
                onRemove={handleBlockRemove}
                onMove={handleBlockMove}
                readOnly={readOnly}
              />
            );
          })
        )}

        {/* Add Block Actions */}
        <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)', my: 0.5 }} />
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<NotesIcon sx={{ fontSize: 16 }} />}
            onClick={() => handleAddBlock('text')}
            disabled={readOnly}
            sx={{ flex: 1, minWidth: 140, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8', borderColor: 'rgba(255,255,255,0.12)', '&:hover': { borderColor: '#4ADE80', bgcolor: 'rgba(74,222,128,0.08)' }}}
          >
            + Текст
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<FormulaIcon sx={{ fontSize: 16 }} />}
            onClick={() => handleAddBlock('formula')}
            disabled={readOnly}
            sx={{ flex: 1, minWidth: 140, textTransform: 'none', fontSize: '0.85rem', '&:hover': { bgcolor: '#3BCC6B' }}}
          >
            + Формула
          </Button>
        </Box>
      </Box>
    </Box>
  );
});
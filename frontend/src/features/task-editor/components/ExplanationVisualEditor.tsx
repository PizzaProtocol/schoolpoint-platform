import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Button,
  IconButton,
  TextField,
  Typography,
} from '@mui/material';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Delete as DeleteIcon,
  DragIndicator as DragHandleIcon,
  Edit as EditIcon,
  Done as DoneIcon,
  Notes as NotesIcon,
  Functions as FormulaIcon,
} from '@mui/icons-material';
import { EquationPreview } from '../../lesson-editor/blocks/math/MathBlock';

/**
 * Free-flow visual editor for the question ОБЪЯСНЕНИЕ field.
 *
 * Why this component exists (and why it is NOT a new editor/renderer):
 * - Storage stays the existing plain-string `$…$` model (backend `TEXT`
 *   column + DTOs), so save/load paths are untouched.
 * - Parsing reuses `parseExplanation`, rendering reuses the single KaTeX
 *   path via `EquationPreview` (safe fallback, never crashes on bad LaTeX).
 * - Formula editing reuses the established canvas pattern (LaTeX field +
 *   live preview); the project has no MathLive-style visual mathfield, and
 *   building one is out of scope.
 */

export interface ExplanationBlock {
  id: string;
  kind: 'text' | 'formula';
  text: string;
}

export interface ExplanationVisualEditorHandle {
  /** Focus the first editable block (text or formula). */
  focus: () => void;
  /** Get the current serialized value. */
  getValue: () => string;
}

interface ExplanationVisualEditorProps {
  value: string;
  onChange: (text: string) => void;
  readOnly?: boolean;
}

/**
 * Legacy step boundary marker: whole line `Шаг N:` (exact, like the
 * `Пример N:` section markers). Recognized on parse ONLY so stored
 * strings keep flowing; never emitted back (see module doc).
 */
export const STEP_MARKER_RE = /^Шаг (\d+):$/u;

/**
 * Example section marker: `Пример N:` (exact). Used for parsing ONLY.
 * We never emit these back — they are synthesized by the sidebar index.
 */
export const EXAMPLE_MARKER_RE = /^Пример (\d+):$/u;

/**
 * Split source into lines, trim trailing spaces, keep empty lines.
 * Intentionally does not normalize internal whitespace.
 */
function splitLines(source: string): string[] {
  return source.split('\n').map((line) => line.replace(/\s+$/u, ''));
}

/**
 * Check if a string consists only of whitespace.
 */
function isBlank(line: string): boolean {
  return line.trim().length === 0;
}

/**
 * Strip `$…$` wrapper from a formula line.
 */
function extractFormula(line: string): string | null {
  const m = line.match(/^\$(.+)\$$/u);
  return m ? m[1] : null;
}

export function isSeparatorText(text: string): boolean {
  return text.trim().startsWith('---') && text.trim().length >= 3;
}

export function isStepMarker(text: string): boolean {
  return STEP_MARKER_RE.test(text.trim());
}

export function isGeneratorHeading(text: string): boolean {
  return EXAMPLE_MARKER_RE.test(text.trim());
}

/**
 * Parse a free-text explanation into blocks.
 * - Plain text lines → `text` blocks.
 * - `$…$` lines → `formula` blocks (validated later).
 * - Step markers & example markers are preserved as `text` blocks.
 * - Blank lines become empty `text` blocks (visual breathing room).
 */
export function parseToBlocks(source: string): ExplanationBlock[] {
  if (!source || source.trim().length === 0) return [];

  const lines = splitLines(source);
  const blocks: ExplanationBlock[] = [];

  for (const line of lines) {
    if (isBlank(line)) {
      blocks.push({ id: crypto.randomUUID(), kind: 'text', text: '' });
      continue;
    }

    const formula = extractFormula(line);
    if (formula !== null) {
      blocks.push({ id: crypto.randomUUID(), kind: 'formula', text: formula });
      continue;
    }

    blocks.push({ id: crypto.randomUUID(), kind: 'text', text: line });
  }

  return blocks;
}

/**
 * Serialize blocks back to the storage string format.
 * - `text` blocks → raw text (may contain step/example markers).
 * - `formula` blocks → wrapped in `$…$`.
 * - Blank blocks → empty lines.
 * - Empty text blocks → empty lines.
 * - Consecutive empty lines are preserved (keeps visual intent).
 */
export function serializeBlocks(blocks: ExplanationBlock[]): string {
  return blocks
    .map((block) => {
      if (block.kind === 'formula') return `$${block.text}$`;
      return block.text;
    })
    .join('\n');
}

export function moveBlock(
  blocks: ExplanationBlock[],
  fromIndex: number,
  toIndex: number,
): ExplanationBlock[] {
  if (fromIndex < 0 || fromIndex >= blocks.length) return blocks;
  if (toIndex < 0 || toIndex >= blocks.length) return blocks;
  if (fromIndex === toIndex) return blocks;

  const next = [...blocks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function insertBlockAt(
  blocks: ExplanationBlock[],
  atIndex: number,
  kind: 'text' | 'formula',
): ExplanationBlock[] {
  const next = [...blocks];
  next.splice(atIndex, 0, { id: crypto.randomUUID(), kind, text: '' });
  return next;
}

export function reorderBlocksOnDrop(
  blocks: ExplanationBlock[],
  activeId: string,
  overId: string,
): ExplanationBlock[] {
  const activeIndex = blocks.findIndex((b) => b.id === activeId);
  const overIndex = blocks.findIndex((b) => b.id === overId);
  if (activeIndex < 0 || overIndex < 0) return blocks;
  return moveBlock(blocks, activeIndex, overIndex);
}

const StaticBlock = memo(function StaticBlock({
  block,
}: { block: ExplanationBlock }): ReactNode {
  if (block.kind === 'formula') {
    return <EquationPreview latex={block.text} displayMode={true} />;
  }
  return (
    <Typography
      component="div"
      sx={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        fontSize: '14px',
        lineHeight: '22px',
        color: '#F3F4F6',
        whiteSpace: 'pre-wrap',
      }}
    >
      {block.text}
    </Typography>
  );
});

const SortableBlockRow = memo(function SortableBlockRow({
  block,
  actions,
  editing,
  draft,
}: {
  block: ExplanationBlock;
  actions: ReturnType<typeof useActions>;
  editing: boolean;
  draft: string;
}): ReactNode {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: block.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: transition ? 0.5 : 1,
  };

  if (block.kind === 'formula') {
    if (editing) {
      return (
        <Box
          ref={setNodeRef}
          style={style}
          {...attributes}
          {...listeners}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1,
            py: 0.5,
            borderRadius: '6px',
            bgcolor: editing ? 'rgba(255,255,255,0.04)' : 'transparent',
          }}
        >
          <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: '#64748B' }}>
            <DragHandleIcon fontSize="small" />
          </Box>
          <TextField
            size="small"
            value={draft}
            onChange={(e) => actions.setFormulaDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                actions.finishFormulaEdit();
              }
              if (e.key === 'Escape') {
                actions.cancelFormulaEdit();
              }
            }}
            sx={{
              flex: 1,
              '& .MuiInputBase-input': {
                color: '#F8FAFC',
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                fontSize: '13px',
              },
              '& .MuiOutlinedInput-notchedOutline': { borderColor: '#4ADE80' },
            }}
            autoFocus
          />
          <IconButton
            size="small"
            onClick={actions.finishFormulaEdit}
            sx={{ color: '#4ADE80' }}
            aria-label="Сохранить формулу"
          >
            <DoneIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            onClick={actions.cancelFormulaEdit}
            sx={{ color: '#94A3B8' }}
            aria-label="Отмена"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      );
    }

    return (
      <Box
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1,
          py: 0.5,
          borderRadius: '6px',
          transition: 'bgcolor 0.15s',
          '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' },
        }}
      >
        <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: '#64748B' }}>
          <DragHandleIcon fontSize="small" />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <EquationPreview latex={block.text} displayMode={false} />
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5, opacity: 0, transition: 'opacity 0.15s' }}>
          <IconButton
            size="small"
            onClick={() => actions.startFormulaEdit(block.id)}
            sx={{ color: '#94A3B8', '&:hover': { color: '#F8FAFC' } }}
            aria-label="Редактировать формулу"
          >
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => actions.removeBlock(block.id)}
            sx={{ color: '#EF4444', '&:hover': { color: '#FCA5A5' } }}
            aria-label="Удалить формулу"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        px: 1,
        py: 0.5,
        borderRadius: '6px',
        transition: 'bgcolor 0.15s',
        '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' },
      }}
    >
      <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: '#64748B', mt: 0.5 }}>
        <DragHandleIcon fontSize="small" />
      </Box>
      <TextField
        size="small"
        value={block.text}
        onChange={(e) => actions.updateText(block.id, e.target.value)}
        multiline
        rows={1}
        sx={{
          flex: 1,
          minWidth: 0,
          '& .MuiInputBase-input': {
            color: '#F3F4F6',
            fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            fontSize: '14px',
            padding: '4px 0',
          },
          '& .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.12)' },
        }}
        placeholder="Введите текст…"
        InputProps={{
          disableUnderline: true,
        }}
      />
      <IconButton
        size="small"
        onClick={() => actions.removeBlock(block.id)}
        sx={{ color: '#EF4444', '&:hover': { color: '#FCA5A5' } }}
        aria-label="Удалить блок"
      >
        <DeleteIcon fontSize="small" />
      </IconButton>
    </Box>
  );
});

function useActions({
  blocks,
  setEditingBlockId,
  setFormulaDraft,
  emit,
}: {
  blocks: ExplanationBlock[];
  setEditingBlockId: React.Dispatch<React.SetStateAction<string | null>>;
  setFormulaDraft: React.Dispatch<React.SetStateAction<string>>;
  emit: (next: ExplanationBlock[]) => void;
}) {
  const removeBlock = useCallback((id: string) => {
    emit(blocks.filter((block) => block.id !== id));
  }, [blocks, emit]);

  const updateText = useCallback((id: string, text: string) => {
    emit(blocks.map((block) => (block.id === id ? { ...block, text } : block)));
  }, [blocks, emit]);

  /** Insert a text/formula paragraph directly below the given block. */
  const insertBelow = useCallback((id: string, kind: 'text' | 'formula') => {
    const at = blocks.findIndex((block) => block.id === id);
    if (at < 0) return;
    const next = insertBlockAt(blocks, at + 1, kind);
    emit(next);
    if (kind === 'formula') {
      // A fresh formula opens in edit mode — that is the action the teacher
      // just asked for («добавить формулу ниже»).
      const inserted = next[at + 1];
      if (inserted?.kind === 'formula') {
        setEditingBlockId(inserted.id);
        setFormulaDraft('');
      }
    }
  }, [blocks, emit, setEditingBlockId, setFormulaDraft]);

  const startFormulaEdit = useCallback((id: string) => {
    const block = blocks.find((b) => b.id === id);
    if (!block || block.kind !== 'formula') return;
    setEditingBlockId(id);
    setFormulaDraft(block.text);
  }, [blocks, setEditingBlockId, setFormulaDraft]);

  const finishFormulaEdit = useCallback(() => {
    setEditingBlockId(null);
    setFormulaDraft('');
  }, [setEditingBlockId, setFormulaDraft]);

  const cancelFormulaEdit = useCallback(() => {
    setEditingBlockId(null);
    setFormulaDraft('');
  }, [setEditingBlockId, setFormulaDraft]);

  return {
    removeBlock,
    updateText,
    insertBelow,
    startFormulaEdit,
    finishFormulaEdit,
    cancelFormulaEdit,
    setFormulaDraft,
  };
}

const ExplanationVisualEditor = forwardRef<ExplanationVisualEditorHandle, ExplanationVisualEditorProps>(
  function ExplanationVisualEditor({ value, onChange, readOnly = false }, ref) {
    const [blocks, setBlocks] = useState<ExplanationBlock[]>(() => parseToBlocks(value));
    // Last string WE emitted: external changes (insert steps, question load)
    // re-parse; our own keystrokes must not (caret stability).
    const lastEmittedRef = useRef<string | null>(null);
    const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
    const [formulaDraft, setFormulaDraft] = useState('');
    const firstTextFieldRef = useRef<HTMLInputElement | null>(null);
    const firstFormulaFieldRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      if (value !== lastEmittedRef.current) {
        lastEmittedRef.current = null;
        setBlocks(parseToBlocks(value));
        setEditingBlockId(null);
      }
    }, [value]);

    const emit = useCallback((next: ExplanationBlock[]) => {
      setBlocks(next);
      const serialized = serializeBlocks(next);
      lastEmittedRef.current = serialized;
      onChange(serialized);
    }, [onChange]);

    const actions = useActions({
      blocks,
      setEditingBlockId,
      setFormulaDraft,
      emit,
    });

    const sensors = useSensors(
      useSensor(PointerSensor, {
        activationConstraint: { distance: 8 },
      }),
    );

    useImperativeHandle(ref, () => ({
      focus: () => {
        // Focus the first editable field
        if (firstTextFieldRef.current) {
          firstTextFieldRef.current.focus();
        } else if (firstFormulaFieldRef.current) {
          firstFormulaFieldRef.current.focus();
        }
      },
      getValue: () => serializeBlocks(blocks),
    }));

    if (readOnly || blocks.length === 0) {
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {blocks.map((block) => (
            <StaticBlock key={block.id} block={block} />
          ))}
        </Box>
      );
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
            {blocks.map((block) => (
              <SortableBlockRow
                key={block.id}
                block={block}
                actions={actions}
                editing={editingBlockId === block.id}
                draft={formulaDraft}
              />
            ))}
          </SortableContext>
        </DndContext>
        {!readOnly && blocks.length > 0 && (
          <Box
            sx={{
              display: 'flex',
              gap: 1,
              pt: 0.5,
            }}
          >
            <Button
              size="small"
              variant="text"
              startIcon={<NotesIcon sx={{ fontSize: 16 }} />}
              onClick={() => actions.insertBelow(blocks[blocks.length - 1].id, 'text')}
              sx={{ flex: 1, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8' }}
            >
              Текст
            </Button>
            <Button
              size="small"
              variant="text"
              startIcon={<FormulaIcon sx={{ fontSize: 16 }} />}
              onClick={() => actions.insertBelow(blocks[blocks.length - 1].id, 'formula')}
              sx={{ flex: 1, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8' }}
            >
              Формула
            </Button>
          </Box>
        )}
      </Box>
    );
  }
);

function handleDragEnd(_event: DragEndEvent) {
  // The drag and drop is handled by SortableContext
}

ExplanationVisualEditor.displayName = 'ExplanationVisualEditor';

export { ExplanationVisualEditor };
export type { ExplanationVisualEditorProps };

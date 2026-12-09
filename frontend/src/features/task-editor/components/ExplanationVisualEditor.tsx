import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Button,
  IconButton,
  TextField,
  Tooltip,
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
  arrayMove,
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
  ArrowDownward as ArrowDownIcon,
  ArrowUpward as ArrowUpIcon,
} from '@mui/icons-material';
import { EquationPreview } from '../../lesson-editor/blocks/math/MathBlock';
import { parseExplanation } from './parseExplanation';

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
 * - No separate step panel, no second explanation model: blocks are a
 *   presentational view over the same string (`value`/`onChange` contract
 *   identical to `ExplanationEditor`).
 *
 * Block model (UI-only, never persisted as such):
 * - the explanation of ONE example is a SINGLE flexible document (flow):
 *   the teacher freely alternates text paragraphs (comments) and math
 *   formulas in any order, e.g. «Приводим к общему знаменателю» followed
 *   by `$$\frac{2\times2}{3\times2}$$` followed by «Умножаем числитель и
 *   знаменатель» followed by the resulting formula — exactly like a
 *   textbook solution. There are no rigid `Шаг N` capsule cards and no
 *   artificial boundaries: every block is equal, every block reorders.
 * - extra visual marks over a fraction (e.g. additional multipliers) are
 *   written by the teacher in the formula's own LaTeX via the `\overset`
 *   command of `SUPPORTED_MATH_COMMANDS` — no separate annotation
 *   element, no positioning layer.
 *
 * Wire format — one plain string, no new storage column:
 *
 *   Приводим к общему знаменателю
 *   $$\frac{2\times2}{3\times2}$$
 *   Умножаем числитель и знаменатель
 *   $$\frac{4}{6}$$
 *
 * Rules:
 * - legacy `Шаг N:` whole-line markers (stored before the rework) are
 *   still recognized on parse but carry no structure anymore: their
 *   content flows into the single document and the marker line itself is
 *   dropped. The teacher's first edit rewrites the string without
 *   markers (self-migrating, exactly like the legacy `Формула N:` →
 *   `Пример N:` section migration in `explanationSections`).
 * - content WITHOUT markers (generator output from
 *   `buildStepsExplanationText`, hand-written text) keeps flowing in
 *   document order: text runs become text blocks, formulas become
 *   formula blocks.
 * - empty blocks are never serialized (no litter).
 *
 * Interaction (no visual clutter):
 * - NO imposed `+ Комментарий` buttons in every vertical gap. The flow
 *   itself is clean: blocks follow each other with compact spacing.
 * - adding is CONTEXTUAL: each block's hover controls carry
 *   [+ Текст] [+ Формула] inserting directly below that block, plus ONE
 *   quiet add-zone at the bottom of the document. The empty document
 *   invites the first block.
 * - EVERY block reorders: delicate ⋮⋮ grip (dnd-kit, repo-precedent
 *   setup) for mouse drags, ↑/↓ for keyboard/touch. No locked kinds —
 *   the teacher owns the textbook order.
 * - block controls live on the block row and appear on hover/focus
 *   (always visible on touch devices), so the default view is clean.
 */

/** One paragraph of the free-flow document: text or a formula. */
export interface ExplanationBlock {
  id: string;
  kind: 'text' | 'formula';
  /** Paragraph text, or LaTeX source for formulas. */
  text: string;
  /** True for `$$…$$` / `\[…\]` formulas (display math). */
  display: boolean;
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
 * Arrow glyphs used as separators. The steps generator
 * (`buildStepsExplanationText`) emits a bare `↓` line before every
 * formula; users may also leave duplicated/whitespace lines behind.
 */
const STEP_SEPARATOR_RE = /^[↓→←↑↔↕⇒⇐⇑⇓⇔⟶⟵]+$/u;

/**
 * Input/label font size. Step captions (e.g. `Находим наименьший общий
 * знаменатель:`) must run as ONE unbroken line on the full row width of the
 * narrow sidebar — 0.9375rem keeps ~38 Cyrillic chars on a single line
 * where 1rem would wrap. Formulas keep their own (larger) KaTeX sizing.
 */
const INPUT_FONT_SIZE = '0.9375rem';
const LATEX_FONT_SIZE = '0.95rem';

/**
 * Boilerplate headings the steps generator emits (`buildStepsExplanationText`:
 * a leading `Пошаговое решение:` line, plus `Пример N:` per section when
 * several math blocks are inserted; pre-rename `Формула N:` still recognized
 * for stored strings). The ОБЪЯСНЕНИЕ section is already titled
 * above this editor, so these lines carry no information — and as blocks
 * they add noise (the heading becomes a stray paragraph).
 */
const GENERATOR_HEADING_RE = /^(Пошаговое решение:|(?:Пример|Формула) \d+:)$/u;

/**
 * True for text carrying no content: whitespace-only or arrow-only lines.
 * Exported for regression tests; the block model itself stays UI-only.
 */
export function isSeparatorText(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length === 0 || STEP_SEPARATOR_RE.test(trimmed);
}

/** True when a whole line is a legacy step boundary marker. */
export function isStepMarker(text: string): boolean {
  return STEP_MARKER_RE.test(text.trim());
}

/**
 * True for generator boilerplate headings (exact match only — user text
 * merely mentioning these words is untouched). Exported for regression tests.
 */
export function isGeneratorHeading(text: string): boolean {
  return GENERATOR_HEADING_RE.test(text.trim());
}

/**
 * True when a text segment carries no document content: every line is
 * blank, a bare arrow separator, a legacy step marker, or a generator
 * boilerplate heading. The generator emits headings back-to-back
 * (`Пошаговое решение:\nПример 1:\n`), which arrive as ONE text
 * segment — hence the line-wise check. Mixed segments (real text + a
 * heading line) are kept whole: only pure boilerplate is dropped, never
 * user content.
 */
function isNonBlockText(text: string): boolean {
  return text.split('\n').every(
    (line) => isSeparatorText(line) || isGeneratorHeading(line) || isStepMarker(line),
  );
}

function newId(): string {
  return crypto.randomUUID();
}

/**
 * Trim the blank lines a text segment inherits from the delimiters around it
 * (a text run is stored as the lines BEFORE the next `$…$` / `$$…$$`, so it
 * carries the line break that separated them). Inner blank lines and line
 * indentation are preserved — only leading/trailing empty lines go.
 */
function cleanTextBlock(raw: string): string {
  const lines = raw.split('\n');
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim().length === 0) start += 1;
  while (end > start && lines[end - 1]!.trim().length === 0) end -= 1;
  return lines.slice(start, end).join('\n');
}

/**
 * Drop structural lines that must never become blocks (legacy `Шаг N:`
 * markers, bare `↓` separators, generator headings), then split the rest
 * into text/formula segments. Exported for regression tests; storage stays
 * the plain string (see module doc).
 *
 * The reading is order-preserving: text runs become text blocks, formulas
 * become formula blocks, whatever the legacy source looked like.
 */
export function parseToBlocks(source: string): ExplanationBlock[] {
  const contentLines = source
    .split('\n')
    .filter((line) => !isStepMarker(line) && !isSeparatorText(line) && !isGeneratorHeading(line));
  const blocks: ExplanationBlock[] = [];
  for (const seg of parseExplanation(contentLines.join('\n'))) {
    if (seg.type === 'text') {
      // Decorative leftovers never become paragraphs: they carry no
      // content and add empty space. Dropped at parse (UI-only model);
      // the next edit drops them from the stored string as well
      // (self-cleaning). Real text, including text merely mentioning
      // these words, is untouched.
      const text = cleanTextBlock(seg.content);
      if (text.length === 0 || isNonBlockText(text)) continue;
      blocks.push({ id: newId(), kind: 'text', text, display: false });
    } else {
      blocks.push({ id: newId(), kind: 'formula', text: seg.content, display: seg.display });
    }
  }
  return blocks;
}

function serializeBlock(block: ExplanationBlock): string {
  if (block.kind !== 'formula') return block.text;
  return block.display ? `$$${block.text}$$` : `$${block.text}$`;
}

/**
 * Blocks ⇄ stored string. Empty blocks are skipped so they can never leak
 * into storage as litter. No markers are emitted: the document IS the
 * explanation. Exported for regression tests.
 */
export function serializeBlocks(blocks: ExplanationBlock[]): string {
  return blocks
    .filter((block) => block.text.trim().length > 0)
    .map(serializeBlock)
    .join('\n');
}

function makeTextBlock(text = ''): ExplanationBlock {
  return { id: newId(), kind: 'text', text, display: false };
}

function makeFormulaBlock(latex = ''): ExplanationBlock {
  return { id: newId(), kind: 'formula', text: latex, display: true };
}

/**
 * Move a block one position up (`dir = -1`) or down (`dir = +1`). Used by
 * the per-block ↑/↓ controls (keyboard/touch path — mouse uses the drag
 * grip). Every block reorders: the teacher owns the textbook order.
 * No-op at the edges and for unknown ids (same array reference back).
 * Exported for regression tests.
 */
export function moveBlock(
  blocks: ExplanationBlock[],
  blockId: string,
  dir: -1 | 1,
): ExplanationBlock[] {
  const from = blocks.findIndex((block) => block.id === blockId);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= blocks.length) return blocks;
  const next = [...blocks];
  const [moved] = next.splice(from, 1);
  if (moved == null) return blocks;
  next.splice(to, 0, moved);
  return next;
}

/**
 * Insert a text/formula block at an exact position in the flow.
 * Out-of-range indexes clamp to the edges. Exported for regression tests.
 */
export function insertBlockAt(
  blocks: ExplanationBlock[],
  at: number,
  kind: 'text' | 'formula',
): ExplanationBlock[] {
  const block = kind === 'formula' ? makeFormulaBlock() : makeTextBlock();
  const next = [...blocks];
  next.splice(Math.max(0, Math.min(at, next.length)), 0, block);
  return next;
}

/**
 * Drop resolution for block drag-and-drop (dnd-kit `onDragEnd`).
 * Every block is draggable to any position (free textbook order);
 * unknown ids / no-op drops return the input array untouched.
 * Exported for regression tests.
 */
export function reorderBlocksOnDrop(
  blocks: ExplanationBlock[],
  activeId: string | number,
  overId: string | number | null | undefined,
): ExplanationBlock[] {
  if (overId == null || activeId === overId) return blocks;
  const oldIndex = blocks.findIndex((block) => block.id === String(activeId));
  const newIndex = blocks.findIndex((block) => block.id === String(overId));
  if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return blocks;
  return arrayMove(blocks, oldIndex, newIndex);
}

/**
 * One flow row: borderless, no capsule card. The text/formula content always
 * takes the FULL row width (captions must never be squeezed into aggressive
 * word-wrap by the controls in the narrow sidebar); the contextual controls
 * float above the row's top-right corner on hover/focus, so the document
 * reads clean at rest.
 */
const FLOW_ROW_SX = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  gap: 0.5,
  px: 0.5,
  py: 0.25,
  borderRadius: 1,
  transition: 'background-color 120ms ease',
  '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
  '&:hover .block-controls, &:focus-within .block-controls': { opacity: 1 },
} as const;

/**
 * Floating contextual toolbar: hidden by default, overlays the row's
 * top-right on hover/focus (content keeps 100% width underneath). On touch
 * devices (`hover: none`) there is no hover — the toolbar stays visible but
 * drops out of the overlay into a static wrapped line below the content, so
 * it never covers the text it controls.
 */
const BLOCK_CONTROLS_SX = {
  display: 'flex',
  alignItems: 'center',
  gap: 0.25,
  opacity: 0,
  transition: 'opacity 120ms ease',
  position: 'absolute',
  right: 4,
  top: 4,
  zIndex: 2,
  bgcolor: 'rgba(13,14,18,0.94)',
  borderRadius: 1,
  px: 0.5,
  py: 0.25,
  boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
  '@media (hover: none)': {
    opacity: 1,
    position: 'static',
    bgcolor: 'transparent',
    boxShadow: 'none',
    marginLeft: 'auto',
    px: 0,
    py: 0,
  },
} as const;

/** Callbacks shared by all rows (bundled to limit prop drilling). */
interface BlockRowActions {
  removeBlock: (id: string) => void;
  updateText: (id: string, text: string) => void;
  insertBelow: (id: string, kind: 'text' | 'formula') => void;
  onStartFormulaEdit: (block: ExplanationBlock) => void;
  onCommitFormulaEdit: () => void;
  onFormulaDraftChange: (text: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
}

/** Small `+ Текст` / `+ Формула` contextual action. */
function AddBlockButton({ label, title, onAdd, ariaLabel }: { label: string; title: string; onAdd: () => void; ariaLabel?: string }): React.JSX.Element {
  return (
    <Tooltip title={title} arrow placement="top">
      <Button
        size="small"
        aria-label={ariaLabel || title}
        onClick={onAdd}
        sx={{ minWidth: 0, px: 0.75, py: 0, fontSize: '0.78rem', textTransform: 'none', color: '#94A3B8' }}
      >
        {label}
      </Button>
    </Tooltip>
  );
}

function DeleteBlockButton({ title, label, onDelete }: { title: string; label: string; onDelete: () => void }): React.JSX.Element {
  return (
    <Tooltip title={title} arrow placement="top">
      <IconButton size="small" aria-label={label} onClick={onDelete} sx={{ p: 0.25 }}>
        <DeleteIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  );
}

/** Keyboard/touch fallback for reorder (drag handle covers mouse). */
function BlockMoveButtons({ index, total, onMove }: { index: number; total: number; onMove: (dir: -1 | 1) => void }): React.JSX.Element {
  return (
    <>
      <Tooltip title="Переместить выше" arrow placement="top">
        <span>
          <IconButton
            size="small"
            aria-label="Переместить выше"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            sx={{ p: 0.25 }}
          >
            <ArrowUpIcon sx={{ fontSize: 15 }} />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Переместить ниже" arrow placement="top">
        <span>
          <IconButton
            size="small"
            aria-label="Переместить ниже"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            sx={{ p: 0.25 }}
          >
            <ArrowDownIcon sx={{ fontSize: 15 }} />
          </IconButton>
        </span>
      </Tooltip>
    </>
  );
}

const StaticBlock = memo(function StaticBlock({
  block,
}: { block: ExplanationBlock }): ReactNode {
  if (block.kind === 'formula') {
    return <EquationPreview latex={block.text} displayMode={block.display} />;
  }
  return (
    <Typography
      component="div"
      sx={{
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        fontSize: INPUT_FONT_SIZE,
        lineHeight: '1.5',
        color: '#F8FAFC',
        whiteSpace: 'pre-wrap',
      }}
    >
      {block.text}
    </Typography>
  );
});

const SortableBlockRow = memo(function SortableBlockRow({
  block,
  index,
  total,
  actions,
  editing,
  draft,
}: {
  block: ExplanationBlock;
  index: number;
  total: number;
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

  // Floating contextual controls for each block
  const blockControls = (
    <Box className="block-controls" sx={BLOCK_CONTROLS_SX}>
      <BlockMoveButtons index={index} total={total} onMove={actions.onMove} />
      <AddBlockButton
        label="+ Текст"
        title="Добавить текст ниже"
        onAdd={() => actions.insertBelow(block.id, 'text')}
        ariaLabel="Добавить текст ниже"
      />
      <AddBlockButton
        label="+ Формула"
        title="Добавить формулу ниже"
        onAdd={() => actions.insertBelow(block.id, 'formula')}
        ariaLabel="Добавить формулу ниже"
      />
      <DeleteBlockButton
        title="Удалить блок"
        label="Удалить блок"
        onDelete={() => actions.removeBlock(block.id)}
      />
    </Box>
  );

  if (block.kind === 'formula') {
    if (editing) {
      return (
        <Box
          ref={setNodeRef}
          style={style}
          {...attributes}
          {...listeners}
          data-testid="explanation-formula-block"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1,
            py: 0.5,
            borderRadius: '6px',
            bgcolor: editing ? 'rgba(255,255,255,0.04)' : 'transparent',
            position: 'relative',
          }}
        >
          {blockControls}
          <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: '#64748B' }}>
            <DragHandleIcon fontSize="small" aria-label="Перетащить блок" />
          </Box>
          <TextField
            size="small"
            value={draft}
            onChange={(e) => actions.onFormulaDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                actions.onCommitFormulaEdit();
              }
              if (e.key === 'Escape') {
                actions.onCommitFormulaEdit();
              }
            }}
            sx={{
              flex: 1,
              '& .MuiInputBase-input': {
                color: '#F8FAFC',
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                fontSize: LATEX_FONT_SIZE,
              },
              '& .MuiOutlinedInput-notchedOutline': { borderColor: '#4ADE80' },
            }}
            autoFocus
          />
          <IconButton
            size="small"
            onClick={actions.onCommitFormulaEdit}
            sx={{ color: '#4ADE80' }}
            aria-label="Сохранить формулу"
          >
            <DoneIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => { actions.removeBlock(block.id); actions.onCommitFormulaEdit(); }}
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
        data-testid="explanation-formula-block"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1,
          py: 0.5,
          borderRadius: '6px',
          transition: 'bgcolor 0.15s',
          '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' },
          position: 'relative',
        }}
      >
        {blockControls}
        <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: '#64748B' }}>
          <DragHandleIcon fontSize="small" aria-label="Перетащить блок" />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <EquationPreview latex={block.text} displayMode={block.display} />
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5, opacity: 0, transition: 'opacity 0.15s' }}>
          <IconButton
            size="small"
            onClick={() => actions.onStartFormulaEdit(block)}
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
      data-testid="explanation-text-block"
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        px: 1,
        py: 0.5,
        borderRadius: '6px',
        transition: 'bgcolor 0.15s',
        '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' },
        position: 'relative',
      }}
    >
      {blockControls}
      <Box {...attributes} {...listeners} sx={{ cursor: 'grab', color: '#64748B', mt: 0.5 }}>
        <DragHandleIcon fontSize="small" aria-label="Перетащить блок" />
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
            fontSize: INPUT_FONT_SIZE,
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

  const startFormulaEdit = useCallback((block: ExplanationBlock) => {
    setEditingBlockId(block.id);
    setFormulaDraft(block.text);
  }, [setEditingBlockId, setFormulaDraft]);

  const finishFormulaEdit = useCallback(() => {
    setEditingBlockId(null);
    setFormulaDraft('');
  }, [setEditingBlockId, setFormulaDraft]);

  return {
    removeBlock,
    updateText,
    insertBelow,
    onStartFormulaEdit: startFormulaEdit,
    onCommitFormulaEdit: finishFormulaEdit,
    onFormulaDraftChange: setFormulaDraft,
    onMove: (id: string, dir: -1 | 1) => {
      const next = moveBlock(blocks, id, dir);
      if (next !== blocks) emit(next);
    },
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
        activationConstraint: { distance: 4 },
      }),
    );

    const handleDragEnd = useCallback((event: DragEndEvent) => {
      const next = reorderBlocksOnDrop(blocks, event.active.id, event.over?.id ?? null);
      if (next !== blocks) emit(next);
    }, [blocks, emit]);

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
        <Box data-testid="explanation-visual-editor" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, py: 0.5, color: '#F8FAFC' }}>
          {blocks.map((block) => (
            <StaticBlock key={block.id} block={block} />
          ))}
        </Box>
      );
    }

    return (
      <Box data-testid="explanation-visual-editor" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, py: 0.5, color: '#F8FAFC' }}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
            {blocks.map((block, index) => (
              <SortableBlockRow
                key={block.id}
                block={block}
                index={index}
                total={blocks.length}
                actions={actions}
                editing={editingBlockId === block.id}
                draft={formulaDraft}
              />
            ))}
          </SortableContext>
        </DndContext>
        {!readOnly && blocks.length > 0 && (
          <Box sx={{ display: 'flex', gap: 1, pt: 0.5 }}>
            <Button
              size="small"
              variant="text"
              startIcon={<NotesIcon sx={{ fontSize: 16 }} />}
              onClick={() => insertBlockAt(blocks, blocks.length, 'text')}
              sx={{ flex: 1, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8' }}
              aria-label="Добавить текст в конец"
            >
              Текст
            </Button>
            <Button
              size="small"
              variant="text"
              startIcon={<FormulaIcon sx={{ fontSize: 16 }} />}
              onClick={() => insertBlockAt(blocks, blocks.length, 'formula')}
              sx={{ flex: 1, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8' }}
              aria-label="Добавить формулу в конец"
            >
              Формула
            </Button>
          </Box>
        )}
      </Box>
    );
  }
);

export { ExplanationVisualEditor };

import { memo, useCallback, useEffect, useRef, useState } from 'react';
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
  Add as AddIcon,
  ArrowDownward as ArrowDownIcon,
  ArrowUpward as ArrowUpIcon,
  Delete as DeleteIcon,
  DragIndicator as DragHandleIcon,
  Edit as EditIcon,
  Done as DoneIcon,
  Notes as NotesIcon,
  Functions as FormulaIcon,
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
 *   by `$\frac{2\times2}{3\times2}$` followed by «Умножаем числитель и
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
 * Boilerplate headings the steps generator emits (`buildStepsExplanationText`:
 * a leading `Пошаговое решение:` line, plus `Пример N:` per section when
 * several math blocks are inserted; pre-rename `Формула N:` still recognized
 * for stored strings). The ОБЪЯСНЕНИЕ section is already titled
 * above this editor, so these lines carry no information — and as blocks
 * they add noise (the heading becomes a stray paragraph).
 */
const GENERATOR_HEADING_RE = /^(Пошаговое решение:|(?:Пример|Формула) \d+:)$/u;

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
  onUpdateText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onInsertBelow: (id: string, kind: 'text' | 'formula') => void;
  onStartFormulaEdit: (block: ExplanationBlock) => void;
  onCommitFormulaEdit: () => void;
  onFormulaDraftChange: (text: string) => void;
}

/** Small `+ Текст` / `+ Формула` contextual action. */
function AddBlockButton({ label, title, onAdd }: { label: string; title: string; onAdd: () => void }): React.JSX.Element {
  return (
    <Tooltip title={title} arrow placement="top">
      <Button
        size="small"
        aria-label={title}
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

function FormulaEditButtons({ editing, onStart, onCommit }: { editing: boolean; onStart: () => void; onCommit: () => void }): React.JSX.Element {
  return editing ? (
    <Tooltip title="Готово" arrow placement="top">
      <IconButton size="small" aria-label="Готово" onClick={onCommit} sx={{ p: 0.25 }} color="success">
        <DoneIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  ) : (
    <Tooltip title="Изменить формулу" arrow placement="top">
      <IconButton size="small" aria-label="Изменить формулу" onClick={onStart} sx={{ p: 0.25 }}>
        <EditIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  );
}

/** Delicate ⋮⋮ grip: the drag activator of every flow block (dnd-kit listeners). */
function BlockDragHandle({ attributes, listeners }: {
  attributes: ReturnType<typeof useSortable>['attributes'];
  listeners: ReturnType<typeof useSortable>['listeners'];
}): React.JSX.Element {
  return (
    <Box
      {...attributes}
      {...listeners}
      aria-label="Перетащить блок"
      title="Перетащить блок"
      sx={{
        display: 'flex', alignItems: 'center',
        cursor: 'grab', touchAction: 'none', color: '#64748B', p: 0.25,
        '&:hover': { color: '#F8FAFC' }, '&:active': { cursor: 'grabbing' },
      }}
    >
      <DragHandleIcon sx={{ fontSize: 16 }} />
    </Box>
  );
}

/** Always-editable inline text input (comment paragraphs). */
function InlineTextField({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (text: string) => void;
}): React.JSX.Element {
  return (
    <TextField
      value={value}
      onChange={(e) => onChange(e.target.value)}
      fullWidth
      multiline
      minRows={1}
      placeholder={placeholder}
      variant="standard"
      InputProps={{
        disableUnderline: true,
        sx: {
          p: 0, fontSize: INPUT_FONT_SIZE, lineHeight: 1.6,
          '& .MuiInputBase-input': { color: '#F8FAFC', '&::placeholder': { color: '#64748B', opacity: 1 } },
        },
      }}
    />
  );
}

function FormulaBody({ block, editing, draft, onDraftChange }: {
  block: ExplanationBlock;
  editing: boolean;
  draft: string;
  onDraftChange: (text: string) => void;
}): React.JSX.Element {
  return (
    <Box
      data-testid="explanation-formula"
      sx={{
        display: 'flex',
        justifyContent: 'center',
        '& .katex': { fontSize: '1.1em' },
      }}
    >
      {editing ? (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <TextField
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            fullWidth
            size="small"
            placeholder="LaTeX, например: \frac{20}{2}"
            inputProps={{ spellCheck: false, 'aria-label': 'LaTeX формулы' }}
            sx={{
              '& .MuiInputBase-root': { bgcolor: 'background.paper', fontFamily: "'JetBrains Mono', monospace", fontSize: LATEX_FONT_SIZE },
            }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 0.5 }}>
            <EquationPreview latex={draft} displayMode={block.display} />
          </Box>
        </Box>
      ) : (
        <EquationPreview latex={block.text} displayMode={block.display} />
      )}
    </Box>
  );
}

/**
 * One paragraph of the flow in edit mode: a text line (always editable)
 * or a formula (KaTeX, ✎ switches to LaTeX field + live preview).
 * Contextual controls (grip, ↑/↓, [+ Текст][+ Формула] below, delete)
 * appear on row hover/focus — nothing clutters the gaps between rows.
 * The sortable values are consumed in the same component that owns the
 * hook call (repo precedent: `LessonBlock`), so no ref-like prop crosses
 * a component boundary.
 */
function SortableBlockRow({ block, index, total, actions, editing, draft }: {
  block: ExplanationBlock;
  index: number;
  total: number;
  actions: BlockRowActions;
  editing: boolean;
  draft: string;
}): React.JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  return (
    <Box
      ref={setNodeRef}
      data-testid={block.kind === 'formula' ? 'explanation-formula-block' : 'explanation-text-block'}
      sx={{
        ...FLOW_ROW_SX,
        transform: CSS.Transform.toString(transform) as string | undefined,
        transition: transition ? `${FLOW_ROW_SX.transition}, ${transition}` : FLOW_ROW_SX.transition,
        opacity: isDragging ? 0.4 : 1,
        position: 'relative',
        zIndex: isDragging ? 1 : 'auto',
      }}
    >
      <Box sx={{ flex: '1 1 100%', minWidth: 0 }}>
        {block.kind === 'formula' ? (
          <FormulaBody block={block} editing={editing} draft={draft} onDraftChange={actions.onFormulaDraftChange} />
        ) : (
          <InlineTextField
            value={block.text}
            placeholder="Пояснение…"
            onChange={(text) => actions.onUpdateText(block.id, text)}
          />
        )}
      </Box>
      <Box className="block-controls" sx={BLOCK_CONTROLS_SX}>
        <BlockDragHandle attributes={attributes} listeners={listeners} />
        <BlockMoveButtons index={index} total={total} onMove={(dir) => actions.onMove(block.id, dir)} />
        <AddBlockButton
          label="+ Текст"
          title="Добавить текст ниже"
          onAdd={() => actions.onInsertBelow(block.id, 'text')}
        />
        <AddBlockButton
          label="+ Формула"
          title="Добавить формулу ниже"
          onAdd={() => actions.onInsertBelow(block.id, 'formula')}
        />
        {block.kind === 'formula' && (
          <FormulaEditButtons
            editing={editing}
            onStart={() => actions.onStartFormulaEdit(block)}
            onCommit={actions.onCommitFormulaEdit}
          />
        )}
        <DeleteBlockButton
          title={block.kind === 'formula' ? 'Удалить формулу' : 'Удалить текст'}
          label={block.kind === 'formula' ? 'Удалить формулу' : 'Удалить текст'}
          onDelete={() => actions.onRemove(block.id)}
        />
      </Box>
    </Box>
  );
}

/** Read-only rendering: plain paragraphs and centered formulas, no badges. */
function StaticBlock({ block }: { block: ExplanationBlock }): React.JSX.Element {
  if (block.kind === 'formula') {
    return (
      <Box data-testid="explanation-formula-block" sx={{ display: 'flex', justifyContent: 'center', px: 0.5, py: 0.25 }}>
        <FormulaBody block={block} editing={false} draft="" onDraftChange={() => {}} />
      </Box>
    );
  }
  return (
    <Box data-testid="explanation-text-block" sx={{ px: 0.5, py: 0.25 }}>
      <StaticTextLines text={block.text} />
    </Box>
  );
}

function StaticTextLines({ text }: { text: string }): React.JSX.Element {
  return (
    <>
      {text.split('\n').map((line, j) => (
        <Typography key={j} variant="body2" sx={{ fontSize: INPUT_FONT_SIZE, lineHeight: 1.6, minHeight: line ? undefined : '1.2em' }}>
          {line || ' '}
        </Typography>
      ))}
    </>
  );
}

export const ExplanationVisualEditor = memo(function ExplanationVisualEditor({
  value,
  onChange,
  readOnly = false,
}: ExplanationVisualEditorProps): ReactNode {
  const [blocks, setBlocks] = useState<ExplanationBlock[]>(() => parseToBlocks(value));
  // Last string WE emitted: external changes (insert steps, question load)
  // re-parse; our own keystrokes must not (caret stability).
  const lastEmittedRef = useRef<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [formulaDraft, setFormulaDraft] = useState('');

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
  }, [blocks, emit]);

  /** Append a text/formula paragraph at the END of the document. */
  const appendBlock = useCallback((kind: 'text' | 'formula') => {
    const next = insertBlockAt(blocks, blocks.length, kind);
    emit(next);
    if (kind === 'formula') {
      const inserted = next[next.length - 1];
      if (inserted?.kind === 'formula') {
        setEditingBlockId(inserted.id);
        setFormulaDraft('');
      }
    }
  }, [blocks, emit]);

  const moveBlockBy = useCallback((id: string, dir: -1 | 1) => {
    const next = moveBlock(blocks, id, dir);
    if (next !== blocks) emit(next);
  }, [blocks, emit]);

  const startFormulaEdit = useCallback((block: ExplanationBlock) => {
    setEditingBlockId(block.id);
    setFormulaDraft(block.text);
  }, []);

  const commitFormulaEdit = useCallback(() => {
    if (editingBlockId == null) return;
    emit(blocks.map((block) => (block.id === editingBlockId ? { ...block, text: formulaDraft } : block)));
    setEditingBlockId(null);
  }, [editingBlockId, formulaDraft, blocks, emit]);

  // Pointer-only DnD (repo precedent: distance gate, no keyboard sensor —
  // blocks keep ↑/↓ buttons as the keyboard/touch reorder path).
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const next = reorderBlocksOnDrop(blocks, event.active.id, event.over?.id ?? null);
    if (next !== blocks) emit(next);
  }, [blocks, emit]);

  const actions: BlockRowActions = {
    onUpdateText: updateText,
    onRemove: removeBlock,
    onMove: moveBlockBy,
    onInsertBelow: insertBelow,
    onStartFormulaEdit: startFormulaEdit,
    onCommitFormulaEdit: commitFormulaEdit,
    onFormulaDraftChange: setFormulaDraft,
  };

  return (
    // NOTE: the only consumer is the dark QuestionComposer column, so text
    // colors are explicit light values (not theme-driven) to stay readable
    // in both app theme modes. KaTeX glyphs follow `currentColor`.
    <Box data-testid="explanation-visual-editor" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, py: 0.5, color: '#F8FAFC' }}>
      {blocks.length === 0 && readOnly && (
        <Typography variant="body2" color="text.disabled" fontStyle="italic" sx={{ px: 1, py: 1 }}>
          Нет объяснения
        </Typography>
      )}
      {blocks.length === 0 && !readOnly && (
        <Box
          sx={{
            border: '1px dashed rgba(255,255,255,0.22)',
            borderRadius: 1.5,
            px: 2, py: 2.5,
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1,
            textAlign: 'center',
          }}
        >
          <NotesIcon sx={{ fontSize: 28, color: '#64748B' }} />
          <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.9rem' }}>
            Пока нет объяснения
          </Typography>
          <Typography variant="caption" sx={{ color: '#94A3B8', fontSize: '0.8rem' }}>
            Свободно чередуйте текст и формулы — как в учебнике
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon sx={{ fontSize: 16 }} />}
              onClick={() => appendBlock('text')}
              sx={{ textTransform: 'none', fontSize: '0.85rem', color: '#F8FAFC', borderColor: 'rgba(255,255,255,0.24)' }}
            >
              Текст
            </Button>
            <Button
              size="small"
              variant="contained"
              startIcon={<AddIcon sx={{ fontSize: 16 }} />}
              onClick={() => appendBlock('formula')}
              sx={{ textTransform: 'none', fontSize: '0.85rem' }}
            >
              Формула
            </Button>
          </Box>
        </Box>
      )}
      {readOnly || blocks.length === 0 ? (
        blocks.map((block) => <StaticBlock key={block.id} block={block} />)
      ) : (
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
      )}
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
            onClick={() => appendBlock('text')}
            sx={{ flex: 1, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8' }}
          >
            Текст
          </Button>
          <Button
            size="small"
            variant="text"
            startIcon={<FormulaIcon sx={{ fontSize: 16 }} />}
            onClick={() => appendBlock('formula')}
            sx={{ flex: 1, textTransform: 'none', fontSize: '0.85rem', color: '#94A3B8' }}
          >
            Формула
          </Button>
        </Box>
      )}
    </Box>
  );
});

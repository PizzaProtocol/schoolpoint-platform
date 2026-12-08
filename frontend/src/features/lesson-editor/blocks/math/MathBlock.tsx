import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, Collapse, TextField, Typography, Alert } from '@mui/material';
import { Functions as MathIcon } from '@mui/icons-material';
import 'katex/dist/katex.min.css';
import type { MathBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createMathBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { updateTextSelectionSnapshot } from '../../model/textSelectionSnapshot';
import { useMathStepEvaluation } from './useMathStepEvaluation';
import { MathConstructorToolbar } from './MathConstructorToolbar';
import { MathResultPanel } from './MathResultPanel';
import { renderLatex } from './renderLatex';
import { autocompleteMathCommands, detectCommandToken, insertCommandAtCursor, replaceCommandToken } from './mathCommands';
import type { MathCommandItem } from './mathCommands';
import { MathCommandHelp } from './MathCommandHelp';
import { MATH_AUTOCOMPLETE_LISTBOX_ID, MathAutocomplete } from './MathAutocomplete';

/**
 * MATH — LaTeX-only storage (backend: `latex`, no HTML persisted).
 * The block is a live LaTeX input + KaTeX preview; no MathLive state mixed
 * into the document model (MathLive is a later iteration).
 *
 * Editing contract: every keystroke commits `latex` straight to the store
 * (updateBlock → revision → autosave), mirroring the TEXT editor pipeline —
 * nothing is lost on blur or Escape. Every way out of the input ends the
 * canvas editing session (focusBlock(null)): a closed editor must never
 * leave the canvas node in `editing` state, which would pin its position
 * (draggable=false + pointer capture stop). Blur releases the session too,
 * so leaving the input makes the block draggable again immediately.
 * In the document (list) editor focusBlock(null) is a no-op, so the editor
 * keeps its own open/close state there.
 *
 * Command reference («?»): opens next to the input without blurring it (the
 * button prevents mousedown focus-steal and the Popover steals no focus), the
 * caret/selection is captured at open and the chosen command is inserted at
 * that exact position (never appended). While the popover is open, focus may
 * move to the portal (search field) — that blur must NOT end the canvas
 * session, so releaseCanvasEditing is skipped until the popover closes.
 *
 * Inline autocomplete (typed `\prefix` → suggestions): a fully local
 * mechanism (no global store) driven by the input's own events. Every
 * change/move of the caret re-detects the `\`-command token right before the
 * cursor (detectCommandToken), prefix-filters the SAME registry the «?»
 * reference uses (autocompleteMathCommands — one source of truth) and shows
 * up to 8 candidates in a portaled Popover anchored to the input, so the
 * canvas/node clipping never hides it. Enter/Tab/click commit the selected
 * candidate by REPLACING the typed token (replaceCommandToken) with the
 * item's `insertion`; the caret lands on the first `insertionPlaceholders`
 * slot and Tab cycles the remaining slots. ArrowUp/ArrowDown move the
 * selection, Escape closes ONLY the popup (stopPropagation keeps the canvas
 * Escape handler from ending the session while the popup is open). The
 * popup never opens over a selected range or after a programmatic insertion
 * (suppression flag), and blur/close of the reference clears it.
 */

interface SuggestionState {
  query: string;
  tokenStart: number;
  tokenEnd: number;
  items: readonly MathCommandItem[];
  selected: number;
}

export function MathBlockEditor({
  block,
  readOnly = false,
  autoFocus = false,
}: {
  block: MathBlock;
  readOnly?: boolean;
  /** Open the LaTeX input immediately (used when a block enters canvas edit mode). */
  autoFocus?: boolean;
}): ReactNode {
  const [live, setLive] = useState(block.data.latex);
  const [showEditor, setShowEditor] = useState(autoFocus || block.data.latex.trim().length === 0);
  const [helpOpen, setHelpOpen] = useState(false);
  // Advanced LaTeX field: kept mounted+expanded by default so the primary
  // constructor never breaks the existing LaTeX-first flow (and its tests);
  // the manager can collapse it once the constructor is sufficient.
  const [showAdvanced, setShowAdvanced] = useState(true);
  // Shared `=`-stepping lifecycle (single transition logic for every math
  // input): explicit `=` starts the engine step sequence at step 0 and each
  // repeated `=` advances it. See `useMathStepEvaluation`.
  const { analysis, anchored, pressEquals } = useMathStepEvaluation(live);
  const [suggestion, setSuggestion] = useState<SuggestionState | null>(null);

  // The popup anchor is the formula input itself (stable for the whole
  // session) — kept in state so the render never touches the ref.
  const [suggestionAnchor, setSuggestionAnchor] = useState<HTMLElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  // Tab stops of the last autocomplete insertion, as absolute positions in
  // the CURRENT input value (shifted on single-character edits, cleared on
  // larger rewrites / after the last stop is passed).
  const placeholdersRef = useRef<number[]>([]);
  // One-shot suppression: right after a programmatic insertion (autocomplete
  // or «?» reference) the caret sits right after the inserted command — the
  // resulting select event must not instantly reopen the popup for it.
  const suppressAutocompleteRef = useRef(false);
  // Caret/selection captured when the reference opens (the input is still
  // focused at that moment), so inserted commands land at the user's cursor.
  const savedSelectionRef = useRef<{ start: number; end: number } | null>(null);

  // The store is the source of truth: re-sync the local draft when the block
  // data changes outside this component (reload, external edit).
  useEffect(() => {
    setLive(block.data.latex);
  }, [block.data.latex]);

  // Opened through a canvas double click (autoFocus): the caret must land at
  // the END of the existing formula — the user edits what is already there
  // (the browser default would put the caret at the start instead).
  useEffect(() => {
    if (!autoFocus || !showEditor) return;
    const input = inputRef.current;
    if (input == null) return;
    const { length } = input.value;
    input.setSelectionRange(length, length);
  }, [autoFocus, showEditor]);

  // The palette «Заголовок» item converts a text selection into a heading —
  // a LaTeX selection is NOT convertible. Mark it as unsupported so the
  // palette becomes a no-op instead of silently creating a heading.
  useEffect(() => {
    if (!showEditor) return;
    const host = surfaceRef.current?.closest<HTMLElement>('[data-block-id]');
    if (host == null) return;
    const doc = host.ownerDocument;
    const capture = (): void => updateTextSelectionSnapshot(host, false);
    const clear = (): void => updateTextSelectionSnapshot(host, true);
    doc.addEventListener('selectionchange', capture);
    const input = inputRef.current;
    input?.addEventListener('mouseup', clear);
    input?.addEventListener('keyup', clear);
    return () => {
      doc.removeEventListener('selectionchange', capture);
      input?.removeEventListener('mouseup', clear);
      input?.removeEventListener('keyup', clear);
    };
  }, [showEditor]);

  const commit = (next: string): void => {
    useEditorStore.getState().updateBlock(block.id, () => ({ latex: next }));
  };

  const closeSuggestion = (): void => {
    setSuggestion(null);
    setSuggestionAnchor(null);
  };

  /**
   * Re-detect the `\`-command token at the caret and refresh the suggestion
   * popup. Runs on every input event and caret move (onSelect), reads the DOM
   * node directly so it never races the controlled value update. The popup
   * opens only for a collapsed caret right after a `\letters` token, closes
   * on plain text, on an unknown command (no runtime error) and once after a
   * programmatic insertion.
   */
  const syncAutocomplete = (): void => {
    const input = inputRef.current;
    if (input == null) return;
    if (suppressAutocompleteRef.current) {
      suppressAutocompleteRef.current = false;
      setSuggestion(null);
      return;
    }
    // A real selection (not a collapsed caret) means the user is about to
    // overwrite — suggestions over it would be replaced anyway.
    if ((input.selectionStart ?? 0) !== (input.selectionEnd ?? 0)) {
      setSuggestion(null);
      return;
    }
    const token = detectCommandToken(input.value, input.selectionStart ?? 0);
    if (token == null) {
      setSuggestion(null);
      return;
    }
    const items = autocompleteMathCommands(token.query);
    if (items.length === 0) {
      // Unknown command (\unknown): just keep the popup closed.
      setSuggestion(null);
      return;
    }
    // The anchor is the input element itself and never changes during a
    // session, so setting it unconditionally is a no-op re-render guard.
    setSuggestionAnchor(input);
    setSuggestion((prev) =>
      prev != null && prev.query === token.query && prev.tokenStart === token.tokenStart
        ? prev
        : { ...token, items, selected: 0 },
    );
  };

  /**
   * Commit the suggestion at `index`: replace the typed token with the item's
   * insertion, place the caret on the first Tab slot (or the insertion's end
   * for commands without slots) and keep focus in the input.
   */
  const acceptSuggestion = (index: number): void => {
    const input = inputRef.current;
    if (input == null || suggestion == null) return;
    const item = suggestion.items[index];
    if (item == null) return;
    const insertion = item.insertion ?? item.command;
    const placeholders = item.insertionPlaceholders ?? [];
    const caretInInsertion = placeholders[0] ?? insertion.length;
    const { text: next, caret } = replaceCommandToken(
      input.value,
      suggestion.tokenStart,
      suggestion.tokenEnd,
      insertion,
      caretInInsertion,
    );
    setSuggestion(null);
    setSuggestionAnchor(null);
    suppressAutocompleteRef.current = true;
    placeholdersRef.current = placeholders.map((position) => suggestion.tokenStart + position);
    setLive(next);
    commit(next);
    window.requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(caret, caret);
    });
  };

  /**
   * Tab after an autocomplete insertion cycles the saved slots (numerator →
   * denominator → …). After the last slot Tab returns to its normal keyboard
   * semantics.
   */
  const navigatePlaceholders = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const input = inputRef.current;
    if (input == null || placeholdersRef.current.length === 0) return;
    const caret = input.selectionStart ?? 0;
    const next = placeholdersRef.current.find((position) => position > caret);
    if (next == null) {
      placeholdersRef.current = [];
      return;
    }
    event.preventDefault();
    input.setSelectionRange(next, next);
  };

  // Keep the saved Tab slots in sync with single-character edits: typing
  // inside a slot shifts every later slot, deletion pulls them back; a
  // multi-character rewrite (paste) invalidates them.
  const shiftPlaceholders = (next: string, caretAfter: number): void => {
    if (placeholdersRef.current.length === 0) return;
    const delta = next.length - live.length;
    if (delta === 0) return;
    if (Math.abs(delta) !== 1) {
      placeholdersRef.current = [];
      return;
    }
    const changeAt = delta > 0 ? caretAfter - delta : caretAfter;
    placeholdersRef.current = placeholdersRef.current.map((position) =>
      position >= changeAt ? position + delta : position,
    );
  };

  // End the canvas editing session: the node turns draggable again and the
  // card returns to its idle look. No-op in the document (list) editor.
  const releaseCanvasEditing = (): void => {
    useEditorStore.getState().focusBlock(null);
  };

  // Close the input AND release the canvas node (uses the same exit path as
  // TEXT: Escape / pane click / another block's click).
  const closeEditor = (): void => {
    closeSuggestion();
    setShowEditor(false);
    releaseCanvasEditing();
  };

  const captureSelection = (): void => {
    const input = inputRef.current;
    if (input == null) return;
    savedSelectionRef.current = { start: input.selectionStart ?? 0, end: input.selectionEnd ?? 0 };
  };

  // Insert a reference command at the saved caret position, commit it through
  // the same live-commit pipeline as typing (one updateBlock → one revision),
  // then hand focus back to the input with the caret after the inserted text.
  const insertCommand = (command: string): void => {
    const input = inputRef.current;
    if (input == null) return;
    const saved = savedSelectionRef.current;
    savedSelectionRef.current = null;
    const { text: next, caret } = insertCommandAtCursor(
      input.value,
      saved?.start ?? input.value.length,
      saved?.end ?? input.value.length,
      command,
    );
    closeSuggestion();
    suppressAutocompleteRef.current = true;
    setLive(next);
    commit(next);
    window.requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(caret, caret);
    });
  };

  // Constructor insertion: evaluable snippet at the caret (or selection),
  // committed through the same live pipeline (one updateBlock → revision).
  // `=` routes through the shared stepping action (`pressEquals`): consumed
  // presses advance the engine steps instead of inserting a character.
  const insertSnippet = (snippet: string): void => {
    if (snippet === '=' && pressEquals()) return;
    const input = inputRef.current;
    const caretInSnippet = snippet === '\\frac{}{}' ? 6 : snippet === '()' ? 1 : snippet.length;
    if (input == null) {
      const next = `${live}${snippet}`;
      setLive(next);
      commit(next);
      return;
    }
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const { text: next } = insertCommandAtCursor(input.value, start, end, snippet);
    const target = start + caretInSnippet;
    closeSuggestion();
    suppressAutocompleteRef.current = true;
    setLive(next);
    commit(next);
    window.requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(target, target);
    });
  };

  const endSessionOrKeepForHelp = (event: React.FocusEvent<HTMLTextAreaElement>): void => {
    // A blur ends the suggestion popup first — it is a child of the caret.
    closeSuggestion();
    // Focus moved inside the editor surface (e.g. Tab onto the «?» button):
    // still one editing session.
    if (event.relatedTarget instanceof Node && surfaceRef.current?.contains(event.relatedTarget)) return;
    // Focus moved into the open reference popover (portal — not a DOM child):
    // keep the session until the popover closes.
    if (helpOpen) return;
    releaseCanvasEditing();
  };

  if (readOnly) {
    return <EquationPreview latex={block.data.latex} />;
  }

  if (showEditor) {
    return (
      <Box ref={surfaceRef} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <MathConstructorToolbar onInsert={insertSnippet} />
        <Button
          size="small"
          variant="text"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((prev) => !prev)}
          sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
        >
          {showAdvanced ? 'Скрыть LaTeX (расширенный режим)' : 'Показать LaTeX (расширенный режим)'}
        </Button>
        <Collapse in={showAdvanced}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
          <TextField
            inputRef={inputRef}
            value={live}
            onChange={(event) => {
              const next = event.target.value;
              shiftPlaceholders(next, event.target.selectionStart ?? 0);
              setLive(next);
              commit(next);
              syncAutocomplete();
            }}
            onBlur={endSessionOrKeepForHelp}
            onKeyDown={(event) => {
              if (suggestion != null) {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  event.stopPropagation();
                  setSuggestion((prev) =>
                    prev == null ? prev : { ...prev, selected: (prev.selected + 1) % prev.items.length },
                  );
                  return;
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  event.stopPropagation();
                  setSuggestion((prev) =>
                    prev == null
                      ? prev
                      : { ...prev, selected: (prev.selected - 1 + prev.items.length) % prev.items.length },
                  );
                  return;
                }
                // Enter/Tab commit the selection ONLY while the popup is open;
                // with the popup closed Enter keeps its existing semantics.
                if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
                  event.preventDefault();
                  event.stopPropagation();
                  acceptSuggestion(suggestion.selected);
                  return;
                }
                if (event.key === 'Tab') {
                  event.preventDefault();
                  event.stopPropagation();
                  acceptSuggestion(suggestion.selected);
                  return;
                }
                if (event.key === 'Escape') {
                  // Close only the popup — stopPropagation keeps the canvas
                  // Escape handler from ending the editing session.
                  event.stopPropagation();
                  closeSuggestion();
                  return;
                }
              }
              // Handle = key for step-by-step evaluation
              if (event.key === '=' && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
                if (pressEquals()) {
                  event.preventDefault();
                  event.stopPropagation();
                  return;
                }
              }
              if (event.key === 'Tab') {
                navigatePlaceholders(event);
                return;
              }
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) closeEditor();
              if (event.key === 'Escape') closeEditor();
            }}
            size="small"
            multiline
            minRows={1}
            maxRows={4}
            autoFocus={autoFocus}
            placeholder={'Введите формулу, например \\sqrt{x^2+1}'}
            inputProps={{
              spellCheck: false,
              'aria-label': 'Математическое выражение (LaTeX)',
              onSelect: () => {
                captureSelection();
                syncAutocomplete();
              },
              'aria-autocomplete': 'list',
              'aria-expanded': suggestion != null,
              'aria-controls': suggestion != null ? MATH_AUTOCOMPLETE_LISTBOX_ID : undefined,
              'aria-activedescendant':
                suggestion != null ? `math-autocomplete-option-${suggestion.selected}` : undefined,
            }}
            sx={{ flex: 1 }}
          />
          <MathCommandHelp
            onCaptureSelection={captureSelection}
            onInsert={insertCommand}
            onClose={() => inputRef.current?.focus()}
            onOpenChange={(open) => {
              setHelpOpen(open);
              // Two popups around the same input would fight — the inline
              // suggestions close when the reference opens.
              if (open) closeSuggestion();
            }}
          />
        </Box>
        </Collapse>
        <MathAutocomplete
          open={suggestion != null}
          items={suggestion?.items ?? []}
          selectedIndex={suggestion?.selected ?? 0}
          anchorEl={suggestionAnchor}
          onPick={acceptSuggestion}
          onClose={closeSuggestion}
        />
        {live.trim().length > 0 && <EquationPreview latex={live} />}
        {anchored && <MathResultPanel analysis={analysis} />}
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Button size="small" variant="contained" onClick={closeEditor} disabled={live.trim().length === 0}>
            Готово
          </Button>
          {block.data.latex.trim().length > 0 && (
            <Button size="small" onClick={closeEditor}>
              Отмена
            </Button>
          )}
        </Box>
      </Box>
    );
  }

  return (
    <Box
      role="button"
      tabIndex={0}
      onClick={() => setShowEditor(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setShowEditor(true);
        }
      }}
      sx={{
        cursor: 'text',
        borderRadius: 1.5,
        px: 1,
        py: 0.5,
        '&:hover': { bgcolor: 'action.hover' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
      }}
      aria-label="Редактировать формулу"
    >
      <EquationPreview latex={block.data.latex} />
    </Box>
  );
}

export const EquationPreview = memo(function EquationPreview({ latex, displayMode = true }: { latex: string; displayMode?: boolean }): ReactNode {
  const html = useMemo(() => renderLatex(latex, displayMode), [latex, displayMode]);
  if (latex.trim().length === 0) {
    return (
      <Typography variant="body2" color="text.disabled" fontStyle="italic">
        Введите математическое выражение (LaTeX)
      </Typography>
    );
  }
  if (html == null) {
    return (
      <Alert severity="warning" sx={{ py: 0.25 }}>
        Не удалось разобрать выражение
      </Alert>
    );
  }
  return (
    <Box
      dangerouslySetInnerHTML={{ __html: html }}
      sx={{
        // Normalize KaTeX vertical spacing for both display and inline modes
        '& .katex': {
          lineHeight: 1.2,
          verticalAlign: 'baseline',
        },
        '& .katex-display': { m: 0.25, py: 0.5, lineHeight: 1.2 },
        '& .katex .cancel': {
          verticalAlign: 'baseline',
        },
        overflowX: 'auto',
      }}
    />
  );
});

export const mathBlockDefinition: BlockDefinition<MathBlock> = {
  type: 'MATH',
  label: 'Математика',
  description: 'Математическое выражение',
  icon: <MathIcon fontSize="small" />,
  createDefault: () => createMathBlock(),
  render: (block) => <EquationPreview latex={block.data.latex} displayMode={true} />,
  editor: (props) => <MathBlockEditor block={props.block} readOnly={props.readOnly} />,
};
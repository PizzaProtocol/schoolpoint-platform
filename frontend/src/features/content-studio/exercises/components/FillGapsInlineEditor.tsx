import React, { useRef, useCallback, useEffect, useLayoutEffect, useMemo, useState, forwardRef, useImperativeHandle } from 'react';
import { Box, Button } from '@mui/material';
import { CheckBoxOutlineBlank as PlaceholderIcon } from '@mui/icons-material';
import { tokens } from '@/shared/design-system/tokens';
import type { ContentBlock, AnswerPlaceholderContentBlock } from '../../questions/types/Question';

const S = {
  border: tokens.dark.border,
  borderLight: 'rgba(255,255,255,0.15)',
  textMuted: tokens.dark.textMuted,
  accent: '#10B981',
  cardBg: '#16181D',
  gapBg: 'rgba(255,255,255,0.06)',
  gapBorder: 'rgba(255,255,255,0.15)',
  gapPlaceholder: 'rgba(255,255,255,0.45)',
  radius: { sm: 6, md: 12 },
} as const;

interface FillGapsInlineEditorProps {
  contentBlocks: ContentBlock[];
  focusedPlaceholderId: string | null;
  onFocusPlaceholder: (id: string) => void;
  onBlocksChange: (blocks: ContentBlock[]) => void;
  onTextSelection: (selection: { blockId: string; start: number; end: number; rect?: DOMRect } | null) => void;
  onSelectionSaved?: (selection: { blockId: string; start: number; end: number; rect?: DOMRect } | null) => void;
  onMakeGap?: () => void;
  readOnly?: boolean;
  /** Called when parent wants to programmatically focus a specific gap (e.g., from right panel click) */
  onFocusRequest?: (id: string) => void;
}

function createGapWidget(
  block: AnswerPlaceholderContentBlock,
  idx: number,
  focusedPlaceholderId: string | null,
  onFocusPlaceholder: (id: string) => void,
  readOnly: boolean,
): HTMLSpanElement {
  const wrapper = document.createElement('span');
  wrapper.contentEditable = 'false';
  wrapper.dataset.gapId = block.id;
  wrapper.dataset.blockIndex = String(idx);
  wrapper.className = 'inline-gap-widget';
  wrapper.style.cssText = 'display: inline-flex; vertical-align: baseline; margin: 0 4px; padding: 0;';

  const inner = document.createElement('span');
  const isFocused = focusedPlaceholderId === block.id;
  const bgColor = isFocused ? 'rgba(16,185,129,0.12)' : S.gapBg;
  const borderColor = isFocused ? S.accent : S.gapBorder;
  const boxShadow = isFocused ? '0 0 0 2px rgba(16,185,129,0.2)' : 'none';
  inner.style.cssText = [
    'display: inline-flex',
    'align-items: baseline',
    'vertical-align: baseline',
    'padding: 1px 7px',
    'min-width: 120px',
    'max-width: 180px',
    'height: 30px',
    'box-sizing: border-box',
    `border: 1px solid ${borderColor}`,
    'border-radius: 5px',
    `background: ${bgColor}`,
    `box-shadow: ${boxShadow}`,
    'cursor: pointer',
    'outline: none',
    'transition: all 150ms ease',
    'font-family: inherit',
    'font-size: inherit',
    'font-weight: inherit',
    'color: inherit',
    'line-height: inherit',
  ].join('; ');
  inner.tabIndex = -1;

  const label = document.createElement('span');
  label.style.cssText = [
    'display: inline',
    'font-size: inherit',
    'font-weight: inherit',
    'font-style: normal',
    'line-height: inherit',
    'white-space: normal',
    'overflow-wrap: anywhere',
  ].join('; ');

  label.textContent = 'Введите ответ...';
  label.style.color = S.gapPlaceholder;
  label.style.fontStyle = 'italic';
  label.style.fontSize = '0.9em';
  inner.appendChild(label);

  inner.addEventListener('mouseenter', () => {
    inner.style.borderColor = S.accent;
    inner.style.boxShadow = '0 0 0 2px rgba(16,185,129,0.15)';
    inner.style.background = 'rgba(16,185,129,0.08)';
  });
  inner.addEventListener('mouseleave', () => {
    if (focusedPlaceholderId !== block.id) {
      inner.style.borderColor = S.gapBorder;
      inner.style.boxShadow = 'none';
      inner.style.background = S.gapBg;
    }
  });

  if (!readOnly) {
    inner.addEventListener('click', (e) => {
      e.stopPropagation();
      onFocusPlaceholder(block.id);
    });
    inner.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      onFocusPlaceholder(block.id);
    });
  }

  wrapper.appendChild(inner);
  return wrapper;
}

function restoreCaretInSpan(span: HTMLElement, offset: number): boolean {
  const textNode = span.firstChild;
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return false;
  const selection = window.getSelection();
  if (!selection) return false;
  try {
    const range = document.createRange();
    const len = Math.min(offset, textNode.textContent?.length ?? 0);
    range.setStart(textNode, len);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  } catch {
    return false;
  }
}

function cleanPastedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(?<!\n)\n(?!\n)/g, ' ')
    .replace(/ +/g, ' ')
    .trim();
}

export interface FillGapsInlineEditorHandle {
  setMakeGapPending: (pending: boolean) => void;
  resetUserEdit: () => void;
  getSavedRange: () => { blockId: string; start: number; end: number; rect?: DOMRect } | null;
}

export const FillGapsInlineEditor = forwardRef<FillGapsInlineEditorHandle, FillGapsInlineEditorProps>(({
  contentBlocks,
  focusedPlaceholderId,
  onFocusPlaceholder,
  onBlocksChange,
  onTextSelection,
  onSelectionSaved,
  onMakeGap,
  readOnly = false,
}, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const prevStructureRef = useRef<string>('');
  const isComposingRef = useRef(false);
  const isUserEditRef = useRef(false);
  const makeGapPendingRef = useRef(false);
  const contentBlocksRef = useRef(contentBlocks);
  const savedRangeRef = useRef<{ blockId: string; start: number; end: number; rect?: DOMRect } | null>(null);
  const [floatingRect, setFloatingRect] = useState<DOMRect | null>(null);

  useImperativeHandle(ref, () => ({
    setMakeGapPending: (pending: boolean) => {
      makeGapPendingRef.current = pending;
    },
    resetUserEdit: () => {
      isUserEditRef.current = false;
    },
    getSavedRange: () => savedRangeRef.current,
  }));

  // Effect to scroll and focus gap when focusedPlaceholderId changes from parent (not user clicks)
  // Runs synchronously (layout effect) so the DOM lookup and .focus() happen
  // immediately after the DOM is committed, with zero frame delay.
  useLayoutEffect(() => {
    if (!containerRef.current) return;
    
    // Only scroll/focus when there's a focused gap ID and we're not in user edit mode
    if (focusedPlaceholderId != null && !isUserEditRef.current) {
      const gapElement = containerRef.current.querySelector(`[data-gap-id="${focusedPlaceholderId}"]`);
      if (gapElement) {
        // Instant scroll without animation, then focus without triggering scroll
        gapElement.scrollIntoView({ 
          behavior: 'auto', 
          block: 'center', 
          inline: 'nearest' 
        });
        // Focus the inner span if it exists and is focusable
        const inner = gapElement.querySelector('span');
        if (inner) {
          (inner as HTMLElement).focus({ preventScroll: true });
        }
      }
    }
  }, [focusedPlaceholderId, containerRef, isUserEditRef]);

  // Effect to update gap widget visual styles when focusedPlaceholderId changes
  // without rebuilding the entire DOM (which would lose caret position).
  useEffect(() => {
    if (!containerRef.current) return;
    const gaps = containerRef.current.querySelectorAll('[data-gap-id]');
    gaps.forEach((gapEl) => {
      const inner = gapEl.querySelector('span');
      if (!inner) return;
      const id = gapEl.getAttribute('data-gap-id');
      const isFocused = id === focusedPlaceholderId;
      const el = inner as HTMLElement;
      if (isFocused) {
        el.style.borderColor = S.accent;
        el.style.background = 'rgba(16,185,129,0.12)';
        el.style.boxShadow = '0 0 0 2px rgba(16,185,129,0.2)';
        el.setAttribute('data-active', 'true');
      } else {
        el.style.borderColor = S.gapBorder;
        el.style.background = S.gapBg;
        el.style.boxShadow = 'none';
        el.removeAttribute('data-active');
      }
    });
  }, [focusedPlaceholderId, containerRef]);

  useEffect(() => {
    contentBlocksRef.current = contentBlocks;
  });

  const structureKey = useMemo(
    () => contentBlocks.map((b) => `${b.type}:${b.id}`).join('|'),
    [contentBlocks],
  );

  useEffect(() => {
    if (!containerRef.current) return;
    if (isUserEditRef.current) {
      if (import.meta.env.DEV) {
        console.log('[FillGaps RECONCILE] SKIP — isUserEditRef true');
      }
      isUserEditRef.current = false;
      return;
    }
    if (prevStructureRef.current === structureKey) return;
    prevStructureRef.current = structureKey;

    if (import.meta.env.DEV) {
      console.log('[FillGaps RECONCILE] structureKey changed, rebuilding DOM', {
        blocks: contentBlocks.map(b => b.type === 'text' ? `TEXT(${b.value.substring(0,20)}...)` : b.type === 'answer_placeholder' ? `GAP(${b.id.substring(0,8)})` : b.type),
      });
    }

    const container = containerRef.current;
    const selection = window.getSelection();
    let cursorBlockIndex = -1;
    let cursorOffset = 0;
    let bareTextOffset = -1;

    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      let node: Node | null = range.startContainer;
      while (node && node !== container) {
        if (node instanceof HTMLElement && node.dataset.blockIndex) {
          cursorBlockIndex = parseInt(node.dataset.blockIndex, 10);
          cursorOffset = range.startOffset;
          break;
        }
        node = node.parentNode;
      }
      if (
        cursorBlockIndex === -1 &&
        range.startContainer.nodeType === Node.TEXT_NODE &&
        range.startContainer.parentNode === container
      ) {
        bareTextOffset = range.startOffset;
      }
    }

    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    contentBlocks.forEach((block, idx) => {
      if (block.type === 'text') {
        const span = document.createElement('span');
        span.dataset.blockIndex = String(idx);
        span.dataset.blockId = block.id;
        span.textContent = block.value;
        span.style.cssText = 'outline: none; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; display: inline; color: inherit; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;';
        if (readOnly) {
          span.style.cursor = 'default';
        }
        container.appendChild(span);
      } else if (block.type === 'answer_placeholder') {
        const gap = createGapWidget(block, idx, focusedPlaceholderId, onFocusPlaceholder, readOnly);
        container.appendChild(gap);
      } else if (block.type === 'math') {
        const span = document.createElement('span');
        span.dataset.blockIndex = String(idx);
        span.dataset.blockId = block.id;
        span.textContent = `$${block.latex}$`;
        span.style.cssText = 'font-style: italic; color: #94A3B8; white-space: pre-wrap;';
        container.appendChild(span);
      }
    });

    if (cursorBlockIndex >= 0 && selection) {
      try {
        const textSpans = container.querySelectorAll<HTMLElement>('[data-block-index]');
        for (const span of textSpans) {
          if (parseInt(span.dataset.blockIndex!, 10) === cursorBlockIndex && span.dataset.blockId) {
            restoreCaretInSpan(span, cursorOffset);
            break;
          }
        }
      } catch {
        /* cursor restore failed — acceptable */
      }
    }

    if (bareTextOffset >= 0 && selection) {
      try {
        const firstSpan = container.querySelector<HTMLElement>('[data-block-index]');
        if (firstSpan) {
          restoreCaretInSpan(firstSpan, bareTextOffset);
        }
      } catch {
        /* cursor restore failed — acceptable */
      }
    }
  }, [structureKey, contentBlocks, readOnly, focusedPlaceholderId, onFocusPlaceholder]);

  const handleInput = useCallback(() => {
    if (isComposingRef.current) return;
    if (makeGapPendingRef.current) return;
    if (!containerRef.current) return;

    const container = containerRef.current;
    const newBlocks: ContentBlock[] = [];

    for (const child of Array.from(container.childNodes)) {
      if (child instanceof HTMLElement && child.dataset.gapId) {
        const gapId = child.dataset.gapId;
        const gapBlock = contentBlocksRef.current.find(
          (b) => b.type === 'answer_placeholder' && b.id === gapId,
        );
        if (gapBlock) {
          newBlocks.push(gapBlock);
        }
        continue;
      }

      let textContent = '';
      if (child instanceof HTMLElement) {
        for (const node of Array.from(child.childNodes)) {
          if (node.nodeType === Node.TEXT_NODE) {
            textContent += node.textContent ?? '';
          } else if (node instanceof HTMLBRElement) {
            textContent += '\n';
          } else {
            textContent += node.textContent ?? '';
          }
        }
      } else {
        textContent = child.textContent ?? '';
      }
      if (!textContent) continue;

      const blockId = (child instanceof HTMLElement && child.dataset.blockId)
        ? child.dataset.blockId
        : null;

      const lastBlock = newBlocks[newBlocks.length - 1];

      if (lastBlock && lastBlock.type === 'text') {
        lastBlock.value += textContent;
      } else {
        const existing = blockId ? contentBlocksRef.current.find((b) => b.id === blockId) : null;
        newBlocks.push({
          type: 'text',
          id: existing ? existing.id : (blockId || crypto.randomUUID()),
          value: textContent,
        });
      }
    }

    if (newBlocks.length > 0) {
      const currentBlocks = contentBlocksRef.current;
      const isSameStructure = newBlocks.length === currentBlocks.length
        && newBlocks.every((b, i) => {
          const cur = currentBlocks[i];
          return cur.id === b.id && cur.type === b.type
            && (b.type === 'text' ? b.value === (cur as typeof b).value : true);
        });

      if (!isSameStructure) {
        if (import.meta.env.DEV) {
          console.log('[FillGaps INPUT] newBlocks:', newBlocks.map(b => b.type === 'text' ? `TEXT(${b.value.substring(0,20)}...)` : b.type === 'answer_placeholder' ? `GAP(${b.id.substring(0,8)})` : b.type));
        }
        isUserEditRef.current = true;
        onBlocksChange(newBlocks);
      }
    }
  }, [onBlocksChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.execCommand('insertLineBreak');
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
    }
  }, []);

  const handleBeforeInput = useCallback(() => {
  }, []);

  const handleCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleCompositionEnd = useCallback(() => {
    isComposingRef.current = false;
    handleInput();
  }, [handleInput]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const raw = e.clipboardData.getData('text/plain');
    if (!raw) return;
    const cleaned = cleanPastedText(raw);
    if (cleaned === raw) return;
    e.preventDefault();
    document.execCommand('insertText', false, cleaned);
  }, []);

  const computeSelection = useCallback((): { blockId: string; start: number; end: number; rect?: DOMRect } | null => {
    const sel = window.getSelection();
    const container = containerRef.current;
    if (!sel || sel.isCollapsed || !container || !sel.rangeCount) {
      if (import.meta.env.DEV) {
        console.log('[FILL_GAPS computeSelection] null — sel:', !!sel, 'collapsed:', sel?.isCollapsed, 'container:', !!container, 'rangeCount:', sel?.rangeCount);
      }
      return null;
    }

    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) {
      if (import.meta.env.DEV) {
        console.log('[FILL_GAPS computeSelection] null — selection outside container');
      }
      return null;
    }

    const selectedText = range.toString().trim();
    if (!selectedText) {
      if (import.meta.env.DEV) {
        console.log('[FILL_GAPS computeSelection] null — empty selection text');
      }
      return null;
    }

    let blockEl: HTMLElement | null = null;
    let curr: Node | null = range.startContainer;
    while (curr && curr !== container) {
      if (curr instanceof HTMLElement && curr.dataset.blockId) {
        blockEl = curr;
        break;
      }
      curr = curr.parentNode;
    }

    if (blockEl && blockEl.dataset.blockId) {
      const blockId = blockEl.dataset.blockId;
      const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT, null);
      let offset = 0;
      let startOffset = -1;
      let endOffset = -1;
      let node = walker.nextNode();

      while (node) {
        if (node === range.startContainer && startOffset === -1) {
          startOffset = offset + range.startOffset;
        }
        if (node === range.endContainer) {
          endOffset = offset + range.endOffset;
          break;
        }
        offset += node.textContent?.length || 0;
        node = walker.nextNode();
      }

      if (startOffset >= 0 && endOffset >= 0 && startOffset < endOffset) {
        const rect = range.getBoundingClientRect();
        if (import.meta.env.DEV) {
          console.log('[FILL_GAPS computeSelection] FOUND via data-block-id:', { blockId, start: startOffset, end: endOffset, selectedText: range.toString() });
        }
        return { blockId, start: startOffset, end: endOffset, rect };
      }
    }

    const blocks = contentBlocksRef.current;
    const fullSelectionText = range.toString();
    const targetBlock = blocks.find(b => b.type === 'text' && b.value.includes(fullSelectionText))
      || blocks.find(b => b.type === 'text' && fullSelectionText.includes(b.value) && b.value.length > 0);

    if (targetBlock && targetBlock.type === 'text') {
      const globalWalker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
      let charOffset = 0;
      let startChar = -1;
      let node = globalWalker.nextNode();

      while (node) {
        if (node === range.startContainer) {
          startChar = charOffset + range.startOffset;
          break;
        }
        charOffset += node.textContent?.length || 0;
        node = globalWalker.nextNode();
      }

      const idxInBlock = targetBlock.value.indexOf(fullSelectionText);
      const start = idxInBlock >= 0 ? idxInBlock : (startChar >= 0 ? startChar : 0);
      const end = start + fullSelectionText.length;

      if (start < end && end <= targetBlock.value.length) {
        const rect = range.getBoundingClientRect();
        if (import.meta.env.DEV) {
          console.log('[FILL_GAPS computeSelection] FOUND via fallback:', { blockId: targetBlock.id, start, end, selectedText: fullSelectionText });
        }
        return { blockId: targetBlock.id, start, end, rect };
      }
    }

    if (import.meta.env.DEV) {
      console.log('[FILL_GAPS computeSelection] null — no matching block found');
    }
    return null;
  }, []);

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const handleSelectionChange = () => {
      const immediate = computeSelection();
      if (immediate) {
        savedRangeRef.current = immediate;
        setFloatingRect(immediate.rect ?? null);
        onSelectionSaved?.(immediate);
        if (import.meta.env.DEV) {
          console.log('[FILL_GAPS selectionchange] immediate saved:', immediate);
        }
      }

      if (timerId !== null) clearTimeout(timerId);
      timerId = setTimeout(() => {
        timerId = null;
        const deferred = computeSelection();
        if (deferred) {
          setFloatingRect(deferred.rect ?? null);
          onTextSelection(deferred);
          if (import.meta.env.DEV) {
            console.log('[FILL_GAPS selectionchange] deferred onTextSelection:', deferred);
          }
        } else {
          setFloatingRect(null);
          onTextSelection(null);
        }
      }, 10);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      if (timerId !== null) clearTimeout(timerId);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [computeSelection, onTextSelection, onSelectionSaved]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleMouseDown = (e: MouseEvent) => {
      setFloatingRect(null);
      if (import.meta.env.DEV) {
        const sel = window.getSelection();
        console.log('[FILL_GAPS mousedown] target:', (e.target as HTMLElement)?.tagName, (e.target as HTMLElement)?.dataset?.blockId, 'sel text:', sel?.toString()?.substring(0, 30), 'detail:', e.detail);
      }
    };
    const handleMouseUp = () => {
      requestAnimationFrame(() => {
        const sel = computeSelection();
        if (sel) {
          onTextSelection(sel);
          if (import.meta.env.DEV) {
            console.log('[FILL_GAPS mouseup] forced onTextSelection:', sel);
          }
        } else {
          onTextSelection(null);
        }
      });
    };
    container.addEventListener('mousedown', handleMouseDown);
    container.addEventListener('mouseup', handleMouseUp);
    return () => {
      container.removeEventListener('mousedown', handleMouseDown);
      container.removeEventListener('mouseup', handleMouseUp);
    };
  }, [onTextSelection, computeSelection]);

  const handleBlur = useCallback(() => {
    setTimeout(() => {
      if (makeGapPendingRef.current) return;
      if (!containerRef.current) return;
      const active = document.activeElement;
      const isInsideParent = active && containerRef.current.parentElement?.contains(active);
      if (import.meta.env.DEV) {
        console.log('[FILL_GAPS blur] activeElement:', active?.tagName, active?.className?.substring(0, 40), 'isInsideParent:', isInsideParent);
      }
      if (isInsideParent) return;
      const domElementCount = containerRef.current.querySelectorAll('[data-block-id], [data-gap-id]').length;
      if (domElementCount !== contentBlocksRef.current.length) {
        if (import.meta.env.DEV) {
          console.log('[FILL_GAPS blur] SKIP — domCount:', domElementCount, 'refCount:', contentBlocksRef.current.length);
        }
        return;
      }
      if (import.meta.env.DEV) {
        console.log('[FILL_GAPS blur] running handleInput, domCount:', domElementCount);
      }
      handleInput();
    }, 0);
  }, [handleInput]);

  return (
    <>
    <Box
      ref={containerRef}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onBeforeInput={handleBeforeInput}
      onCompositionStart={handleCompositionStart}
      onCompositionEnd={handleCompositionEnd}
      onBlur={handleBlur}
      data-composer-root
      data-testid="fill-gaps-inline-editor"
      sx={{
          display: 'block',
          width: '100%',
          maxWidth: '100%',
          minHeight: 180,
          px: 3,
          py: '20px',
          pb: 4,
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          fontSize: '16px',
          fontWeight: 400,
          lineHeight: 2.0,
          color: '#F1F5F9',
          letterSpacing: '-0.011em',
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
          bgcolor: S.cardBg,
          border: `1px solid ${S.border}`,
          borderRadius: `${S.radius.md}px`,
          outline: 'none',
          overflow: 'visible',
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
          whiteSpace: 'pre-wrap',
          '&:focus': {
            outline: 'none',
            borderColor: S.accent,
          },
          '&:focus-visible': {
            outline: 'none',
          },
          '& ::selection, &::selection': {
            backgroundColor: 'rgba(16, 185, 129, 0.25)',
            color: tokens.dark.textPrimary,
          },
          '.inline-gap-widget': {
            display: 'inline-block',
            verticalAlign: 'baseline',
          },
        }}
      />
      {floatingRect && onMakeGap && (
        <Box
          sx={{
            position: 'fixed',
            top: floatingRect.top - 40,
            left: floatingRect.left + floatingRect.width / 2,
            transform: 'translateX(-50%)',
            zIndex: 1300,
            pointerEvents: 'auto',
          }}
        >
          <Button
            size="small"
            startIcon={<PlaceholderIcon sx={{ fontSize: 14 }} />}
            onClick={(e) => { e.stopPropagation(); onMakeGap(); }}
            onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.75rem',
              color: '#0F172A',
              bgcolor: '#4ADE80',
              borderRadius: '16px',
              px: 1.5,
              py: 0.25,
              boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
              whiteSpace: 'nowrap',
              '&:hover': { bgcolor: '#3BCC6B' },
            }}
          >
            Сделать пропуск
          </Button>
        </Box>
      )}
    </>
  );
});

FillGapsInlineEditor.displayName = 'FillGapsInlineEditor';

export default FillGapsInlineEditor;

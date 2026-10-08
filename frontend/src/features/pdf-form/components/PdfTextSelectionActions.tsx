import React from 'react';
import {
    IconButton,
    Tooltip,
    Typography,
    Fade,
    Paper,
} from '@mui/material';
import {
    ContentCopy as CopyIcon,
    Search as SearchIcon,
    Close as CloseIcon,
} from '@mui/icons-material';
import type { PdfTextSelection } from '../hooks/usePdfTextSelection';

interface PdfTextSelectionActionsProps {
    selection: PdfTextSelection | null;
    onCopy: () => void;
    onSearch: (query: string) => void;
    onClose: () => void;
}

interface AnchorRect {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
}

const POPUP_GAP = 8;
const VIEWPORT_MARGIN = 8;

/**
 * Anchor = bounding rect of the REAL browser Selection Range
 * (union of `range.getClientRects()`, fallback `getBoundingClientRect()`).
 * `selection.bbox` is only a fallback for environments without a live
 * Selection (e.g. jsdom) — it is itself derived from the Range, never from
 * TextLayer / page origin.
 */
function getAnchorRect(selection: PdfTextSelection | null): AnchorRect | null {
    try {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            if (range && !range.collapsed) {
                const rects: Array<{ left: number; top: number; right: number; bottom: number }> = [];
                if (typeof range.getClientRects === 'function') {
                    const list = range.getClientRects();
                    for (let i = 0; i < list.length; i += 1) {
                        const r =
                            typeof list.item === 'function' ? list.item(i) : (list as unknown as ArrayLike<{ left: number; top: number; right: number; bottom: number; width: number; height: number }>)[i];
                        if (r && (r.width > 0 || r.height > 0)) rects.push(r);
                    }
                }
                if (rects.length === 0 && typeof range.getBoundingClientRect === 'function') {
                    const b = range.getBoundingClientRect();
                    if (b && (b.width > 0 || b.height > 0)) rects.push(b);
                }
                if (rects.length > 0) {
                    let left = Infinity;
                    let top = Infinity;
                    let right = -Infinity;
                    let bottom = -Infinity;
                    for (const r of rects) {
                        left = Math.min(left, r.left);
                        top = Math.min(top, r.top);
                        right = Math.max(right, r.right);
                        bottom = Math.max(bottom, r.bottom);
                    }
                    return { top, bottom, left, right, width: right - left, height: bottom - top };
                }
            }
        }
    } catch {
        // Never let geometry crash the popup — fall through to bbox.
    }
    if (selection) {
        const b = selection.bbox;
        return {
            left: b.x,
            top: b.y,
            right: b.x + b.width,
            bottom: b.y + b.height,
            width: b.width,
            height: b.height,
        };
    }
    return null;
}

export function PdfTextSelectionActions({
  selection,
  onCopy,
  onSearch,
  onClose,
}: PdfTextSelectionActionsProps): React.JSX.Element | null {
  // Hooks must stay above any conditional return (Rules of Hooks):
  // hook order has to be identical for selection=null and selection=value.
  const paperRef = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ top: selection?.bbox.y ?? 0, left: selection?.bbox.x ?? 0 });
  const settleRaf = React.useRef(0);
  const settleGen = React.useRef(0);

  const updatePosition = React.useCallback(() => {
    if (!selection || !paperRef.current) return;
    const anchor = getAnchorRect(selection);
    if (!anchor) return;
    const popupRect = paperRef.current.getBoundingClientRect();
    const popupW = popupRect.width || 0;
    const popupH = popupRect.height || 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Horizontally center on the selection, clamped to the viewport.
    let left = anchor.left + anchor.width / 2 - popupW / 2;
    left = Math.min(Math.max(left, VIEWPORT_MARGIN), Math.max(VIEWPORT_MARGIN, vw - popupW - VIEWPORT_MARGIN));

    // Prefer ABOVE the selection so the popup never covers selected text;
    // fall BELOW only when there is not enough room on top.
    const topAbove = anchor.top - popupH - POPUP_GAP;
    const topBelow = anchor.bottom + POPUP_GAP;
    let top: number;
    if (topAbove >= VIEWPORT_MARGIN) {
      top = topAbove;
    } else if (topBelow + popupH <= vh - VIEWPORT_MARGIN) {
      top = topBelow;
    } else {
      // Neither side fully fits: use the side with more free space, clamped.
      const spaceAbove = anchor.top - VIEWPORT_MARGIN;
      const spaceBelow = vh - VIEWPORT_MARGIN - anchor.bottom;
      if (spaceBelow >= spaceAbove) {
        top = Math.min(topBelow, Math.max(VIEWPORT_MARGIN, vh - popupH - VIEWPORT_MARGIN));
      } else {
        top = Math.max(VIEWPORT_MARGIN, Math.min(topAbove, vh - popupH - VIEWPORT_MARGIN));
      }
    }
    setPos({ top, left });
  }, [selection]);

  // Recompute on the next animation frames until the anchor rect stops
  // moving, then stop (self-terminating). A single resize-time recompute can
  // sample transient geometry: window 'resize' fires before async reflow
  // settles (flex recentering, scroll-anchoring, transitions), leaving a
  // stale popup over the text. rAF callbacks run post-layout, so iterating
  // until the anchor is stable guarantees settled coordinates.
  const recomputeUntilStable = React.useCallback(() => {
    settleGen.current += 1;
    const gen = settleGen.current;
    cancelAnimationFrame(settleRaf.current);
    let frames = 0;
    let lastKey = '';
    const tick = () => {
      if (gen !== settleGen.current || !paperRef.current) return;
      const anchor = getAnchorRect(selection);
      const key = anchor
        ? `${anchor.top},${anchor.bottom},${anchor.left},${anchor.right}`
        : 'none';
      updatePosition();
      frames += 1;
      if (frames < 2 || (key !== lastKey && frames < 12)) {
        lastKey = key;
        settleRaf.current = requestAnimationFrame(tick);
      }
    };
    settleRaf.current = requestAnimationFrame(tick);
  }, [selection, updatePosition]);

  // useLayoutEffect: position before paint so the popup never flashes over text.
  React.useLayoutEffect(() => {
    if (!selection) return;
    updatePosition();
    recomputeUntilStable();
    return () => {
      settleGen.current += 1;
      cancelAnimationFrame(settleRaf.current);
    };
  }, [selection, updatePosition, recomputeUntilStable]);

  // Recompute on scroll (capture: catches inner container scrolls),
  // resize, and re-render while the popup is open. Scroll/selectionchange
  // recompute immediately (live anchor + sync layout = exact); resize uses
  // the settle loop (async reflow, see above).
  React.useEffect(() => {
    if (!selection) return;
    const handleResize = () => recomputeUntilStable();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', handleResize);
    document.addEventListener('selectionchange', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('selectionchange', updatePosition);
    };
  }, [selection, updatePosition, recomputeUntilStable]);

  if (!selection || !selection.text.trim()) return null;

    return (
        <Fade in={!!selection}>
            <Paper
                ref={paperRef}
                elevation={4}
                data-testid="pdf-selection-popup"
                style={{ top: pos.top, left: pos.left }}
                sx={{
                    position: 'fixed',
                    zIndex: 9999,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.5,
                    px: 1,
                    py: 0.5,
                    bgcolor: 'background.paper',
                    borderRadius: 1.5,
                    boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
                    pointerEvents: 'auto',
                }}
            >
                <Tooltip title="Copy" placement="top" arrow>
                    <span>
                        <IconButton
                            size="small"
                            onClick={onCopy}
                            aria-label="Copy selected text"
                            sx={{ minWidth: 36, minHeight: 36 }}
                        >
                            <CopyIcon fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>

                <Tooltip title="Search" placement="top" arrow>
                    <span>
                        <IconButton
                            size="small"
                            onClick={() => onSearch(selection.text)}
                            aria-label={`Search for "${selection.text}"`}
                            sx={{ minWidth: 36, minHeight: 36 }}
                        >
                            <SearchIcon fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>

                <Typography
                    variant="caption"
                    sx={{
                        maxWidth: 160,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        userSelect: 'none',
                        fontSize: '0.75rem',
                        color: 'text.secondary',
                    }}
                >
                    {selection.text}
                </Typography>

                <Tooltip title="Close" placement="top" arrow>
                    <span>
                        <IconButton
                            size="small"
                            onClick={onClose}
                            aria-label="Close selection"
                            sx={{ minWidth: 36, minHeight: 36 }}
                        >
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>
            </Paper>
        </Fade>
    );
}

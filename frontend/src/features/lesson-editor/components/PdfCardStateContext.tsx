import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export interface PdfCardPosition {
  x: number;
  y: number;
}

export type PdfCardPositionMode = 'anchor' | 'free';

export interface PdfCardState {
  pinned: boolean;
  collapsed: boolean;
  /** Overlay-local position. Used only when pinned === false and mode === 'free'. */
  position: PdfCardPosition | null;
  positionMode: PdfCardPositionMode;
}

interface PdfCardStateContextValue {
  getState: (blockId: string) => PdfCardState;
  setPinned: (blockId: string, pinned: boolean) => void;
  setCollapsed: (blockId: string, collapsed: boolean) => void;
  togglePinned: (blockId: string) => void;
  toggleCollapsed: (blockId: string) => void;
  setPosition: (blockId: string, position: PdfCardPosition) => void;
  setPositionMode: (blockId: string, mode: PdfCardPositionMode) => void;
}

export const DEFAULT_PDF_CARD_STATE: PdfCardState = {
  pinned: false,
  collapsed: false,
  position: null,
  positionMode: 'anchor',
};

export interface StoredPdfCardState {
  pinned: boolean;
  collapsed: boolean;
  position: { x: number; y: number } | null;
  positionMode: 'anchor' | 'free';
}

function pdfCardStorageKey(lessonId: string | number | null | undefined): string {
  const id = lessonId != null && String(lessonId).length > 0 ? String(lessonId) : 'default';
  return `schoolpoint:editor:pdf_cards:${id}`;
}

function isValidPosition(v: unknown): v is { x: number; y: number } {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { x: unknown }).x === 'number' &&
    typeof (v as { y: unknown }).y === 'number' &&
    Number.isFinite((v as { x: number }).x) &&
    Number.isFinite((v as { y: number }).y)
  );
}

function loadPdfCardStates(lessonId: string | number | null | undefined): Map<string, PdfCardState> {
  if (typeof window === 'undefined') return new Map();
  try {
    const raw = window.localStorage.getItem(pdfCardStorageKey(lessonId));
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return new Map();
    const entries = Object.entries(parsed as Record<string, unknown>);
    const map = new Map<string, PdfCardState>();
    for (const [blockId, value] of entries) {
      if (typeof value !== 'object' || value === null) continue;
      const v = value as Partial<StoredPdfCardState>;
      const pinned = typeof v.pinned === 'boolean' ? v.pinned : false;
      const collapsed = typeof v.collapsed === 'boolean' ? v.collapsed : false;
      const positionMode: PdfCardPositionMode = v.positionMode === 'free' ? 'free' : 'anchor';
      let position: PdfCardPosition | null = null;
      if (v.position != null && isValidPosition(v.position)) {
        position = { x: v.position.x, y: v.position.y };
      }
      // free mode without position is inconsistent — normalize to anchor
      if (positionMode === 'free' && position == null) continue;
      map.set(blockId, { pinned, collapsed, position, positionMode });
    }
    return map;
  } catch {
    return new Map();
  }
}

function savePdfCardStates(lessonId: string | number | null | undefined, states: Map<string, PdfCardState>): void {
  if (typeof window === 'undefined') return;
  try {
    const obj: Record<string, StoredPdfCardState> = {};
    for (const [blockId, st] of states) {
      obj[blockId] = {
        pinned: st.pinned,
        collapsed: st.collapsed,
        position: st.position,
        positionMode: st.positionMode,
      };
    }
    window.localStorage.setItem(pdfCardStorageKey(lessonId), JSON.stringify(obj));
  } catch {
    // quota or serialization error — ignore, state remains in memory
  }
}

const PdfCardStateContext = createContext<PdfCardStateContextValue | undefined>(undefined);

export function PdfCardStateProvider({
  children,
  lessonId,
}: {
  children: React.ReactNode;
  lessonId?: string | number | null;
}): React.JSX.Element {
  const [states, setStates] = useState<Map<string, PdfCardState>>(() => loadPdfCardStates(lessonId));

  // Live mirror of `states` for the stable `getState` reader. MUST be updated
  // during render (not in an effect): `usePdfCardState` calls `getState` in the
  // same commit that re-renders after `togglePinned`. An effect-backed ref is
  // still pointing at the PREVIOUS map in that render — the pin click then
  // appears dead (label and pinned-area never flip) because the consumer reads
  // stale `pinned` and no further render is scheduled after the effect runs.
  const statesRef = useRef(states);
  statesRef.current = states;

  const getState = useCallback(
    (blockId: string): PdfCardState => {
      return statesRef.current.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
    },
    [],
  );

  const setPinned = useCallback((blockId: string, pinned: boolean) => {
    setStates((prev) => {
      const next = new Map(prev);
      const prevState = prev.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
      next.set(blockId, { ...prevState, pinned });
      return next;
    });
  }, []);

  const setCollapsed = useCallback((blockId: string, collapsed: boolean) => {
    setStates((prev) => {
      const next = new Map(prev);
      const prevState = prev.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
      next.set(blockId, { ...prevState, collapsed });
      return next;
    });
  }, []);

  const togglePinned = useCallback(
    (blockId: string) => {
      setStates((prev) => {
        const current = prev.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
        const next = new Map(prev);
        next.set(blockId, { ...current, pinned: !current.pinned });
        return next;
      });
    },
    [],
  );

  const toggleCollapsed = useCallback((blockId: string) => {
    setStates((prev) => {
      const next = new Map(prev);
      const prevState = prev.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
      next.set(blockId, { ...prevState, collapsed: !prevState.collapsed });
      return next;
    });
  }, []);

  const setPosition = useCallback((blockId: string, position: PdfCardPosition) => {
    setStates((prev) => {
      const next = new Map(prev);
      const prevState = prev.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
      next.set(blockId, { ...prevState, position, positionMode: 'free' as const });
      return next;
    });
  }, []);

  const setPositionMode = useCallback((blockId: string, mode: PdfCardPositionMode) => {
    setStates((prev) => {
      const next = new Map(prev);
      const prevState = prev.get(blockId) ?? DEFAULT_PDF_CARD_STATE;
      next.set(blockId, { ...prevState, positionMode: mode });
      return next;
    });
  }, []);

  // Sync every change to localStorage (covers togglePinned, toggleCollapsed, setPosition, resetPosition via setPositionMode)
  useEffect(() => {
    savePdfCardStates(lessonId, states);
  }, [lessonId, states]);

  // When lessonId changes while provider stays mounted, reload its bucket
  useEffect(() => {
    setStates(loadPdfCardStates(lessonId));
  }, [lessonId]);

  // Memoized context value: identity changes ONLY when the card states (or a
  // setter, which never changes) change — never on unrelated provider
  // re-renders (StrictMode replay, lessonId prop pass-through, parent churn).
  // NOTE: `states` is a deliberate dep — without it consumers would never see
  // pin/collapse/position updates (a fully frozen value never notifies).
  const ctxValue = useMemo<PdfCardStateContextValue>(
    () => ({ getState, setPinned, setCollapsed, togglePinned, toggleCollapsed, setPosition, setPositionMode }),
    [states, getState, setPinned, setCollapsed, togglePinned, toggleCollapsed, setPosition, setPositionMode],
  );

  return (
    <PdfCardStateContext.Provider value={ctxValue}>
      {children}
    </PdfCardStateContext.Provider>
  );
}

export function usePdfCardState(blockId: string): PdfCardState & {
  togglePinned: () => void;
  toggleCollapsed: () => void;
  setPosition: (pos: PdfCardPosition) => void;
} {
  const ctx = useContext(PdfCardStateContext);
  const togglePinnedRaw = ctx?.togglePinned;
  const toggleCollapsedRaw = ctx?.toggleCollapsed;
  const setPositionRaw = ctx?.setPosition;
  const togglePinned = useCallback(() => {
    togglePinnedRaw?.(blockId);
  }, [togglePinnedRaw, blockId]);
  const toggleCollapsed = useCallback(() => {
    toggleCollapsedRaw?.(blockId);
  }, [toggleCollapsedRaw, blockId]);
  const setPosition = useCallback(
    (pos: PdfCardPosition) => {
      setPositionRaw?.(blockId, pos);
    },
    [setPositionRaw, blockId],
  );
  const state = ctx?.getState(blockId) ?? DEFAULT_PDF_CARD_STATE;
  const value = useMemo(
    () => ({
      ...state,
      togglePinned,
      toggleCollapsed,
      setPosition,
    }),
    [state, togglePinned, toggleCollapsed, setPosition],
  );
  if (!ctx) {
    throw new Error('usePdfCardState must be used within PdfCardStateProvider');
  }
  return value;
}

export function usePdfCardStateOptional(blockId: string): PdfCardState | undefined {
  const ctx = useContext(PdfCardStateContext);
  return ctx?.getState(blockId);
}

/**
 * The raw per-block state lookup (`getState`).
 *
 * Needed by the geometry layer: the move-to-top scan must know whether a card
 * is PINNED (it then lives in the editor-level pinned band, not in the canvas
 * flow space) — a predicate over block ids, not a single card's state.
 */
export function usePdfCardStateLookup(): ((blockId: string) => PdfCardState) | undefined {
  const ctx = useContext(PdfCardStateContext);
  return ctx?.getState;
}

export function usePdfCardPinState(blockId: string): { pinned: boolean; togglePinned: () => void } | undefined {
  const ctx = useContext(PdfCardStateContext);
  const togglePinnedRaw = ctx?.togglePinned;
  const togglePinned = useCallback(() => {
    togglePinnedRaw?.(blockId);
  }, [togglePinnedRaw, blockId]);
  const state = ctx?.getState(blockId);
  const value = useMemo(
    () => (state ? { pinned: state.pinned, togglePinned } : undefined),
    [state, togglePinned],
  );
  if (!ctx) return undefined;
  return value;
}

// Generic alias — pinned state is now shared for any canvas card (PDF, SENTENCE_BUILDER, …)
export const useCardPinState = usePdfCardPinState;
export const useCardPinStateOptional = usePdfCardStateOptional;

import React, { useRef, useEffect, useCallback, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField, PdfPageBounds, PdfSuggestedLine } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import type { TextLayerResponse } from '../api/textLayerClient';
import type { PdfAnnotation, PdfPoint } from '../model/annotationTypes';
import { ANNOTATION_DEFAULTS } from '../model/annotationTypes';
import { usePdfTextSelection } from '../hooks/usePdfTextSelection';
import { usePdfSearch } from '../hooks/usePdfSearch';
import { PdfSearchPanel, PdfSearchTrigger } from './PdfSearchPanel';
import { PdfTextSelectionActions } from './PdfTextSelectionActions';
import { PdfPage } from './PdfPage';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';

interface PdfViewerProps {
  pdf: PDFDocumentProxy;
  fields: PdfExerciseField[];
  annotations?: PdfAnnotation[];
  mode: EditorMode;
  selectedFieldId: string | null;
  /** Source PDF page indices included in the exercise. null = all pages. */
  sourcePageIndices: number[] | null;
  /** Single source of truth for displayed page: exercise index (0-based) */
  currentPageIndex: number;
  onFieldSelect: (fieldId: string | null) => void;
  onFieldValueChange: (fieldId: string, value: string | boolean) => void;
  onFieldAdd: (field: PdfExerciseField) => void;
  onFieldDelete: (fieldId: string) => void;
  onFieldMove: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onFieldResize: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onTabNavigation: (currentFieldId: string | null, shiftKey: boolean) => void;
  fillValues: FillValuesMap;
  fillActiveFieldId: string | null;
  onFillFieldValueChange: (fieldId: string, value: FieldValue) => void;
  onFillFieldFocus: (fieldId: string) => void;
  onFillTabKey: (fieldId: string, shiftKey: boolean) => void;
  onFillSetFieldRef: (fieldId: string, el: HTMLElement | null) => void;
  onFillClearActiveField: () => void;
  onPageChange?: (pageIndex: number) => void;
  zoom?: number;
  textLayer?: TextLayerResponse | null;
  isStudentPreview?: boolean;
  onOpenAnswerSettings?: (fieldId: string) => void;
  onPageDimensionsChange?: (pageIndex: number, width: number, height: number, bounds?: PdfPageBounds) => void;
  annotationTool?: import('../model/annotationTypes').AnnotationTool;
  onAnnotationAdd?: (annotation: PdfAnnotation) => void;
  onAnnotationUpdate?: (annotation: PdfAnnotation) => void;
  onAnnotationDelete?: (annotationId: string) => void;
  annotationStyles?: { PENCIL: import('../model/annotationTypes').AnnotationStyle; BRUSH: import('../model/annotationTypes').AnnotationStyle; TEXT_BOX: import('../model/annotationTypes').AnnotationStyle };
  eraserRadiusPx?: number;
  /** Programmatic TEXT_BOX placement (toolbar instant-create). Null = no request. */
  placementRequest?: TextBoxPlacementRequest | null;
  /** Fired when a programmatic placement is cancelled via Escape. */
  onPlacementCancel?: () => void;
  /** Fired whenever the selected TEXT_BOX changes on any page. */
  onTextBoxSelectionChange?: (annotationId: string | null) => void;
  /** Esc/toggle disarm request from the 1-click text tool. */
  onTextToolDisarm?: () => void;
  /** 1-click TEXT field placement tool. */
  fieldPlacementActive?: boolean;
  onFieldPlaceAtPoint?: (pageIndex: number, point: PdfPoint) => void;
  /** Author FILL: click selects/drags fields, double-click opens text input. */
  authorInteractiveFields?: boolean;
  /**
   * Page-content night mode (Phase 3, canvas-only). Optional for backward
   * compatibility; forwarded to every `PdfPage`.
   */
  nightMode?: boolean;
  suggestedFields?: PdfExerciseField[];
  suggestedLines?: PdfSuggestedLine[];
  onSuggestionFieldAccept?: (fieldId: string) => void;
  onSuggestionFieldReject?: (fieldId: string) => void;
  onSuggestionLineAccept?: (lineId: string) => void;
}

export function PdfViewer({
  pdf,
  fields,
  annotations,
  mode,
  selectedFieldId,
  sourcePageIndices,
  currentPageIndex,
  onFieldSelect,
  onFieldValueChange,
  onFieldAdd,
  onFieldDelete,
  onFieldMove,
  onFieldResize,
  onTabNavigation,
  fillValues,
  fillActiveFieldId,
  onFillFieldValueChange,
  onFillFieldFocus,
  onFillTabKey,
  onFillSetFieldRef,
  onFillClearActiveField,
  onPageChange,
  zoom = 1,
  textLayer,
  isStudentPreview = false,
  onOpenAnswerSettings,
  onPageDimensionsChange,
  annotationTool = 'SELECT',
  onAnnotationAdd,
  onAnnotationUpdate,
  onAnnotationDelete,
  annotationStyles,
  eraserRadiusPx = 12,
  placementRequest = null,
  onPlacementCancel,
  onTextBoxSelectionChange,
  onTextToolDisarm,
  fieldPlacementActive = false,
  onFieldPlaceAtPoint,
  authorInteractiveFields = false,
  nightMode = false,
  suggestedFields = [],
  suggestedLines = [],
  onSuggestionFieldAccept,
  onSuggestionFieldReject,
  onSuggestionLineAccept,
}: PdfViewerProps): React.JSX.Element {
  const effectiveSourcePageIndices =
    sourcePageIndices ?? Array.from({ length: pdf.numPages }, (_, i) => i);
  const currentSourcePageIndex = effectiveSourcePageIndices[currentPageIndex];
  // Value-stable key of the page composition: length alone misses replaces /
  // reorders with the same count, and the raw array identity is unstable (the
  // fallback branch allocates a new array every render). String equality makes
  // the observer effect re-run exactly when the composition actually changes.
  const pageIndicesKey = effectiveSourcePageIndices.join(',');

  const textPages = textLayer?.pages ?? [];
  // Declared before the selection hook: the viewer root scopes text
  // selection ownership when several viewers show the same document.
  const containerRef = useRef<HTMLDivElement>(null);
  const { selection, clearSelection } = usePdfTextSelection(textPages, containerRef);

  // Existing search engine (single source of truth — no second implementation).
  const {
    query: searchQuery,
    setQuery: setSearchQuery,
    currentIndex: searchCurrentIndex,
    setCurrentIndex: setSearchCurrentIndex,
    activeResult: searchActiveResult,
    resultCount: searchResultCount,
    open: searchOpen,
    setOpen: setSearchOpen,
    nextResult: searchNextResult,
    previousResult: searchPreviousResult,
    clearSearch,
  } = usePdfSearch(textLayer ?? null);

  const handleCopy = useCallback(() => {
    const text = selection?.text;
    if (text) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    clearSelection();
  }, [selection, clearSelection]);

  const handleSearch = useCallback(
    (query: string) => {
      setSearchCurrentIndex(0);
      setSearchQuery(query);
      setSearchOpen(true);
      clearSelection();
    },
    [setSearchCurrentIndex, setSearchQuery, setSearchOpen, clearSelection],
  );

  const handleSearchQueryChange = useCallback(
    (query: string) => {
      setSearchCurrentIndex(0);
      setSearchQuery(query);
    },
    [setSearchCurrentIndex, setSearchQuery],
  );

  const handleCloseActions = useCallback(() => {
    clearSelection();
  }, [clearSelection]);

  // Ephemeral highlight for the active search result (existing HIGHLIGHT annotation type).
  // Ordering is fully determined by sortOrder (-1 = below authoring strokes);
  // createdAt is a stable placeholder since the annotation is derived, not authored.
  const searchHighlights = useMemo<PdfAnnotation[]>(() => {
    if (!searchOpen || !searchActiveResult) return [];
    return [
      {
        id: `search-${searchActiveResult.pageIndex}-${searchActiveResult.lineIndex}`,
        pageIndex: searchActiveResult.pageIndex,
        type: 'HIGHLIGHT',
        color: ANNOTATION_DEFAULTS.HIGHLIGHT.color,
        opacity: ANNOTATION_DEFAULTS.HIGHLIGHT.opacity,
        rects: [{ ...searchActiveResult.lineBbox }],
        sortOrder: -1,
        createdAt: 0,
      },
    ];
  }, [searchOpen, searchActiveResult]);

  const [searchAnchor, setSearchAnchor] = useState<HTMLElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const isProgrammaticScrollRef = useRef(false);
  const programmaticTimeoutRef = useRef<number | null>(null);

  // VIEW mode: continuous vertical viewer with IntersectionObserver
  const isViewMode = mode === 'VIEW';

  const setPageRef = useCallback((relativeIdx: number, el: HTMLDivElement | null) => {
    if (el) {
      pageRefs.current.set(relativeIdx, el);
    } else {
      pageRefs.current.delete(relativeIdx);
    }
  }, []);

  // Scroll to currentPageIndex when it changes via arrows / pagination.
  // Continuous VIEW: scroll ONLY the PDF container (never the outer lesson
  // canvas). Per-page FILL/DESIGN: each page starts at the top.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (programmaticTimeoutRef.current) {
      window.clearTimeout(programmaticTimeoutRef.current);
      programmaticTimeoutRef.current = null;
    }
    if (!isViewMode) {
      isProgrammaticScrollRef.current = false;
      try {
        if (typeof container.scrollTo === 'function') container.scrollTo({ top: 0 });
        else container.scrollTop = 0;
      } catch {
        container.scrollTop = 0;
      }
      return;
    }
    const target = pageRefs.current.get(currentPageIndex);
    if (!target) return;
    isProgrammaticScrollRef.current = true;
    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const top = Math.max(0, container.scrollTop + (targetRect.top - containerRect.top));
    try {
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top, behavior: 'smooth' });
      } else {
        container.scrollTop = top;
      }
    } catch {
      container.scrollTop = top;
    }
    programmaticTimeoutRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 800);
    return () => {
      if (programmaticTimeoutRef.current) {
        window.clearTimeout(programmaticTimeoutRef.current);
        programmaticTimeoutRef.current = null;
      }
    };
  }, [currentPageIndex, isViewMode]);

  // IntersectionObserver to sync scroll -> currentPageIndex
  useEffect(() => {
    if (!isViewMode || !onPageChange) return;
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticScrollRef.current) return;
        // Find most visible entry
        let maxRatio = 0;
        let bestIdx: number | null = null;
        for (const entry of entries) {
          if (entry.intersectionRatio > maxRatio) {
            maxRatio = entry.intersectionRatio;
            const idxStr = (entry.target as HTMLElement).dataset.pdfPageIndex;
            if (idxStr != null) bestIdx = Number(idxStr);
          }
        }
        if (bestIdx != null && maxRatio > 0.1) {
          // Only update if different and not programmatic
          if (bestIdx !== currentPageIndex) {
            onPageChange(bestIdx);
          }
        }
      },
      {
        root: container,
        threshold: [0, 0.25, 0.5, 0.75, 1],
        rootMargin: '0px',
      }
    );

    // Observe all page wrappers
    pageRefs.current.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
    // NOTE: keyed on pageIndicesKey (composition), not .length: a delete+add
    // pair or a reorder keeps the length but swaps DOM nodes, and the observer
    // must re-subscribe to the new elements. Callback refs populate
    // pageRefs.current during commit, so they are already set when this
    // passive effect (re-)observes — no delayed re-attach stub is needed.
  }, [isViewMode, onPageChange, currentPageIndex, pageIndicesKey]);

  // Jump to the page containing the active search result (source page index → relative index).
  useEffect(() => {
    if (!searchOpen || !searchActiveResult || !onPageChange) return;
    const relativeIdx = effectiveSourcePageIndices.indexOf(searchActiveResult.pageIndex);
    if (relativeIdx >= 0 && relativeIdx !== currentPageIndex) {
      onPageChange(relativeIdx);
    }
  }, [searchOpen, searchActiveResult, effectiveSourcePageIndices, currentPageIndex, onPageChange]);

  if (effectiveSourcePageIndices.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 16 }}>
        <span style={{ color: '#999', fontSize: 12 }}>Нет страниц для отображения</span>
      </div>
    );
  }

  if (!isViewMode && currentSourcePageIndex == null) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 16 }}>
        <span style={{ color: '#999', fontSize: 12 }}>Нет страниц для отображения</span>
      </div>
    );
  }

  return (
    <div
      ref={(el) => {
        containerRef.current = el;
        setSearchAnchor(el);
      }}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16,
        padding: 16,
        overflow: 'auto',
        height: '100%',
        width: '100%',
      }}
    >
      <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 5 }}>
        <PdfSearchTrigger onClick={() => setSearchOpen(true)} />
      </div>
      <PdfSearchPanel
        open={searchOpen}
        anchorEl={searchAnchor}
        onClose={clearSearch}
        query={searchQuery}
        onQueryChange={handleSearchQueryChange}
        currentIndex={searchCurrentIndex}
        resultCount={searchResultCount}
        onNext={searchNextResult}
        onPrevious={searchPreviousResult}
        activeResult={searchActiveResult}
      />
      {effectiveSourcePageIndices.map((sourceIdx, relativeIdx) => {
        const isCurrent = relativeIdx === currentPageIndex;
        const shouldRender = isViewMode || isCurrent;
        if (!shouldRender) return null;
        return (
          <div
            key={sourceIdx}
            ref={(el) => setPageRef(relativeIdx, el)}
            data-pdf-page-index={relativeIdx}
            data-source-page={sourceIdx}
            style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
          >
            <PdfPage
              pdf={pdf}
              pageIndex={sourceIdx}
              fields={fields}
              annotations={annotations}
              mode={mode}
              selectedFieldId={selectedFieldId}
              onFieldSelect={onFieldSelect}
              onFieldValueChange={onFieldValueChange}
              onFieldAdd={onFieldAdd}
              onFieldDelete={onFieldDelete}
              onFieldMove={onFieldMove}
              onFieldResize={onFieldResize}
              onTabNavigation={onTabNavigation}
              fillValues={fillValues}
              fillActiveFieldId={fillActiveFieldId}
              onFillFieldValueChange={onFillFieldValueChange}
              onFillFieldFocus={onFillFieldFocus}
              onFillTabKey={onFillTabKey}
              onFillSetFieldRef={onFillSetFieldRef}
              onFillClearActiveField={onFillClearActiveField}
              zoom={zoom}
              textLayerPage={textPages.find((p) => p.pageIndex === sourceIdx) ?? null}
              isStudentPreview={isStudentPreview}
              onOpenAnswerSettings={onOpenAnswerSettings}
              onPageDimensionsChange={onPageDimensionsChange}
              annotationTool={annotationTool}
              onAnnotationAdd={onAnnotationAdd}
              onAnnotationUpdate={onAnnotationUpdate}
              onAnnotationDelete={onAnnotationDelete}
              annotationStyles={annotationStyles}
              eraserRadiusPx={eraserRadiusPx}
              searchHighlights={searchHighlights}
              placementRequest={placementRequest}
              onPlacementCancel={onPlacementCancel}
              onTextBoxSelectionChange={onTextBoxSelectionChange}
              onTextToolDisarm={onTextToolDisarm}
              fieldPlacementActive={fieldPlacementActive}
              onFieldPlaceAtPoint={onFieldPlaceAtPoint}
              authorInteractiveFields={authorInteractiveFields}
              nightMode={nightMode}
              suggestedFields={suggestedFields}
              suggestedLines={suggestedLines}
              onSuggestionFieldAccept={onSuggestionFieldAccept}
              onSuggestionFieldReject={onSuggestionFieldReject}
              onSuggestionLineAccept={onSuggestionLineAccept}
            />
          </div>
        );
      })}
      {selection?.text.trim() && (
        <PdfTextSelectionActions
          selection={selection}
          onCopy={handleCopy}
          onSearch={handleSearch}
          onClose={handleCloseActions}
        />
      )}
    </div>
  );
}

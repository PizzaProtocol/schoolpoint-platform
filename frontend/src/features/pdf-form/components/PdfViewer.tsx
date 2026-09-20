import React, { useRef, useEffect, useCallback } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import { PdfPage } from './PdfPage';

interface PdfViewerProps {
  pdf: PDFDocumentProxy;
  fields: PdfExerciseField[];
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
}

export function PdfViewer({
  pdf,
  fields,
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
}: PdfViewerProps): React.JSX.Element {
  const effectiveSourcePageIndices =
    sourcePageIndices ?? Array.from({ length: pdf.numPages }, (_, i) => i);
  const currentSourcePageIndex = effectiveSourcePageIndices[currentPageIndex];

  const containerRef = useRef<HTMLDivElement>(null);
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

  // Scroll to currentPageIndex when it changes via arrows
  useEffect(() => {
    if (!isViewMode) return;
    const target = pageRefs.current.get(currentPageIndex);
    if (target && containerRef.current) {
      isProgrammaticScrollRef.current = true;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (programmaticTimeoutRef.current) window.clearTimeout(programmaticTimeoutRef.current);
      programmaticTimeoutRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 600);
    }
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
  }, [isViewMode, onPageChange, currentPageIndex, effectiveSourcePageIndices.length]);

  // Re-observe when pages change
  useEffect(() => {
    if (!isViewMode) return;
    const container = containerRef.current;
    if (!container) return;
    // Small delay to ensure refs are set
    const id = window.setTimeout(() => {
      // Force re-attach observer if needed - handled by previous effect deps
    }, 100);
    return () => window.clearTimeout(id);
  }, [effectiveSourcePageIndices, isViewMode]);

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

  // Stable container: same PDFDocumentProxy and same PdfPage keys across
  // VIEW <-> FILL <-> DESIGN. Only visibility changes, not identity.
  // This keeps PDF.js transport alive and Page Canvas shared.
  return (
    <div
      ref={containerRef}
      style={{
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
            />
          </div>
        );
      })}
    </div>
  );
}

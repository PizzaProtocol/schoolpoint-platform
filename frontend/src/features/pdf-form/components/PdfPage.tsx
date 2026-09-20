import React, { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import { Page, pdfjs } from 'react-pdf';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import { domRectToPdfRect, clampRectToPage, pdfPageDimensions } from '../pdf/pdfCoordinates';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();
import { PdfFieldOverlay } from './PdfFieldOverlay';
import { PdfFormFillLayer } from './PdfFormFillLayer';

interface PdfPageProps {
  pdf: PDFDocumentProxy;
  pageIndex: number;
  fields: PdfExerciseField[];
  mode: EditorMode;
  selectedFieldId: string | null;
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
  /** Responsive width in CSS pixels; if omitted the component measures its container. */
  width?: number;
  /** Zoom multiplier (1 = fit width). Multiplies measured/container width. */
  zoom?: number;
}

const DEFAULT_PDF_SCALE = 1.5;

export function PdfPage({
  pdf,
  pageIndex,
  fields,
  mode,
  selectedFieldId,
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
  width: propWidth,
  zoom = 1,
}: PdfPageProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<import('pdfjs-dist').PageViewport | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const pageProxyRef = useRef<PDFPageProxy | null>(null);

  const pageFields = useMemo(
    () => fields.filter((f) => f.pageIndex === pageIndex),
    [fields, pageIndex]
  );

  const baseMeasuredWidth = propWidth ?? measuredWidth;
  const responsiveWidth = baseMeasuredWidth != null ? baseMeasuredWidth * (zoom ?? 1) : null;

  // Measure container width for responsive high-res rendering
  useEffect(() => {
    if (propWidth != null) return;
    const el = measureRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        if (w > 0) setMeasuredWidth((prev) => (prev === w ? prev : w));
      }
    });
    ro.observe(el);
    // initial sync
    const rect = el.getBoundingClientRect();
    if (rect.width > 0) setMeasuredWidth(rect.width);
    return () => ro.disconnect();
  }, [propWidth]);

  // Recompute viewport when responsive width changes after page is loaded
  useEffect(() => {
    const page = pageProxyRef.current;
    if (!page || responsiveWidth == null || responsiveWidth <= 0) return;
    const base = page.getViewport({ scale: 1 });
    if (base.width <= 0) return;
    const scale = responsiveWidth / base.width;
    setViewport(page.getViewport({ scale }));
  }, [responsiveWidth]);

  const handlePageLoad = useCallback(
    (page: PDFPageProxy) => {
      pageProxyRef.current = page;
      if (responsiveWidth != null && responsiveWidth > 0) {
        const base = page.getViewport({ scale: 1 });
        const scale = responsiveWidth / base.width;
        setViewport(page.getViewport({ scale }));
      } else {
        setViewport(page.getViewport({ scale: DEFAULT_PDF_SCALE }));
      }
    },
    [pageIndex, responsiveWidth]
  );

  const handleDragStart = useCallback(
    (e: React.MouseEvent) => {
      if (mode !== 'DESIGN') return;
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      setIsDragging(true);
      setDragStart({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      setDragCurrent({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    },
    [mode]
  );

  const handleDragMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      const container = containerRef.current;
      if (!container) return;
      setDragCurrent({ x: e.clientX - container.getBoundingClientRect().left, y: e.clientY - container.getBoundingClientRect().top });
    },
    [isDragging]
  );

  const handleDragEnd = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging || !dragStart || !viewport) {
        setIsDragging(false);
        setDragStart(null);
        setDragCurrent(null);
        return;
      }

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const endX = e.clientX - rect.left;
      const endY = e.clientY - rect.top;

      const domLeft = Math.min(dragStart.x, endX);
      const domTop = Math.min(dragStart.y, endY);
      const domWidth = Math.abs(endX - dragStart.x);
      const domHeight = Math.abs(endY - dragStart.y);

      setIsDragging(false);
      setDragStart(null);
      setDragCurrent(null);

      const pdfRect = domRectToPdfRect(
        { left: domLeft, top: domTop, width: domWidth, height: domHeight },
        viewport
      );

      if (pdfRect.width < 20 || pdfRect.height < 20) return;

      const pageDims = pdfPageDimensions(viewport);
      const clamped = clampRectToPage(pdfRect, pageDims.width, pageDims.height, 20);

      onFieldAdd({
        id: crypto.randomUUID(),
        name: `field_${crypto.randomUUID().slice(0, 8)}`,
        type: 'TEXT',
        pageIndex,
        rect: clamped,
        value: '',
        required: false,
        readOnly: false,
      });
    },
    [isDragging, dragStart, viewport, pageIndex, onFieldAdd]
  );

  const handleBackgroundClick = useCallback(
    (e: React.MouseEvent) => {
      if (mode === 'DESIGN') {
        if (e.target === e.currentTarget) onFieldSelect(null);
      }
    },
    [mode, onFieldSelect]
  );

  const dragPreview = isDragging && dragStart && dragCurrent ? {
    left: Math.min(dragStart.x, dragCurrent.x),
    top: Math.min(dragStart.y, dragCurrent.y),
    width: Math.abs(dragCurrent.x - dragStart.x),
    height: Math.abs(dragCurrent.y - dragStart.y),
  } : null;

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
  const pageWidthProp = responsiveWidth != null && responsiveWidth > 0 ? responsiveWidth : undefined;
  const pageScaleProp = pageWidthProp == null ? DEFAULT_PDF_SCALE : undefined;

  return (
    <div
      ref={measureRef}
      style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
    >
      <div
        ref={containerRef}
        style={{
          position: 'relative',
          display: 'inline-block',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          cursor: mode === 'DESIGN' ? 'crosshair' : 'default',
        }}
        onMouseDown={handleDragStart}
        onMouseMove={handleDragMove}
        onMouseUp={handleDragEnd}
        onClick={handleBackgroundClick}
      >
        <Page
          pdf={pdf}
          pageIndex={pageIndex}
          width={pageWidthProp}
          scale={pageScaleProp}
          devicePixelRatio={dpr}
          renderAnnotationLayer={false}
          renderTextLayer={false}
          onLoadSuccess={handlePageLoad}
        />
      {viewport && mode === 'FILL' && (
        <PdfFormFillLayer
          pageIndex={pageIndex}
          viewport={viewport}
          fields={fields}
          values={fillValues}
          activeFieldId={fillActiveFieldId}
          onFieldValueChange={onFillFieldValueChange}
          onFieldFocus={onFillFieldFocus}
          onTabKey={onFillTabKey}
          setFieldRef={onFillSetFieldRef}
          onClearActiveField={onFillClearActiveField}
          selectedFieldId={selectedFieldId}
          onFieldSelect={onFieldSelect}
        />
      )}
      {viewport && mode !== 'FILL' && (
        <PdfFieldOverlay
          fields={pageFields}
          viewport={viewport}
          mode={mode}
          selectedFieldId={selectedFieldId}
          onFieldSelect={onFieldSelect}
          onFieldValueChange={onFieldValueChange}
          onFieldDelete={onFieldDelete}
          onFieldMove={onFieldMove}
          onFieldResize={onFieldResize}
          onTabNavigation={onTabNavigation}
        />
      )}
        {dragPreview && (
          <div
            style={{
              position: 'absolute',
              left: dragPreview.left,
              top: dragPreview.top,
              width: dragPreview.width,
              height: dragPreview.height,
              border: '2px dashed #1976d2',
              background: 'rgba(25, 118, 210, 0.1)',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>
    </div>
  );
}

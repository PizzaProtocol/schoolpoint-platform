import React, { memo, useRef, useState, useCallback, useMemo, useEffect } from 'react';
import { Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/TextLayer.css';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField, PdfPageBounds, PdfSuggestedLine } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle, PdfPoint } from '../model/annotationTypes';
import { DEFAULT_ANNOTATION_STYLES } from '../model/annotationTypes';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import { domRectToPdfRect, clampRectToPage, pdfPageDimensions, viewportPointToPdfPoint, getFieldVisualDomRect } from '../pdf/pdfCoordinates';
import { MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT, isMultilineTextField } from '../model/fieldConstraints';
import { fillTextFontPx } from '../model/fillTextSize';
import { normalizeTrueFalse, TRUE_FALSE_COLORS } from '../model/trueFalse';
import { resolveFillTextColor } from './PdfFormFillLayer';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();
import { PdfFormFillLayer } from './PdfFormFillLayer';
import { PdfAnnotationLayer } from './PdfAnnotationLayer';
import { PdfStrokeInteractionLayer } from './PdfStrokeInteractionLayer';
import { PdfEraserInteractionLayer } from './PdfEraserInteractionLayer';
import { PdfTextAnnotationLayer } from './PdfTextAnnotationLayer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';
import { TextLayerOverlay } from './TextLayerOverlay';
import { PdfSuggestionOverlay } from './PdfSuggestionOverlay';
import type { TextPage as TextLayerPage } from '../api/textLayerClient';

interface PdfPageProps {
  pdf: PDFDocumentProxy;
  pageIndex: number;
  fields: PdfExerciseField[];
  annotations?: PdfAnnotation[];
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
  onOpenTextSettings?: (fieldId: string) => void;
  /** Responsive width in CSS pixels; if omitted the component measures its container. */
  width?: number;
  /** Zoom multiplier (1 = fit width). Multiplies measured/container width. */
  zoom?: number;
  onPageDimensionsChange?: (pageIndex: number, width: number, height: number, bounds?: PdfPageBounds) => void;
  /** Annotation tool state (Phase 4) */
  annotationTool?: AnnotationTool;
  onAnnotationAdd?: (annotation: PdfAnnotation) => void;
  onAnnotationUpdate?: (annotation: PdfAnnotation) => void;
  onAnnotationDelete?: (annotationId: string) => void;
  annotationStyles?: { PENCIL: AnnotationStyle; BRUSH: AnnotationStyle; TEXT_BOX: AnnotationStyle };
  eraserRadiusPx?: number;
  isStudentPreview?: boolean;
  onOpenAnswerSettings?: (fieldId: string) => void;
  textLayerPage?: TextLayerPage | null;
  searchHighlights?: import('../model/annotationTypes').PdfAnnotation[];
  /** Programmatic TEXT_BOX placement (toolbar instant-create). Null = no request. */
  placementRequest?: TextBoxPlacementRequest | null;
  /** Fired when a programmatic placement is cancelled via Escape. */
  onPlacementCancel?: () => void;
  /** Fired whenever the selected TEXT_BOX changes on this page. */
  onTextBoxSelectionChange?: (annotationId: string | null) => void;
  /** Esc/empty-area disarm request from the 1-click text tool. */
  onTextToolDisarm?: () => void;
  /** 1-click TEXT field placement tool (FILL authoring only). */
  fieldPlacementActive?: boolean;
  onFieldPlaceAtPoint?: (pageIndex: number, point: PdfPoint) => void;
  /** Author FILL interaction: click select/drag, double-click edit. */
  authorInteractiveFields?: boolean;
  /**
   * Page-content night mode (Phase 3). Consumed only as a
   * `data-pdf-night` DOM attribute driving a canvas-scoped CSS filter —
   * never a React `key`, never a PDF.js option, DOM/SVG layers untouched.
   */
  nightMode?: boolean;
  /** E5.1 transient detection suggestions (ghost layer). */
  suggestedFields?: PdfExerciseField[];
  suggestedLines?: PdfSuggestedLine[];
  onSuggestionFieldAccept?: (fieldId: string) => void;
  onSuggestionFieldReject?: (fieldId: string) => void;
  onSuggestionLineAccept?: (lineId: string) => void;
}

const DEFAULT_PDF_SCALE = 1.5;
const EMPTY_ANNOTATIONS: PdfAnnotation[] = [];
const EMPTY_SEARCH_HIGHLIGHTS: PdfAnnotation[] = [];
const EMPTY_SUGGESTED_FIELDS: PdfExerciseField[] = [];
const EMPTY_SUGGESTED_LINES: PdfSuggestedLine[] = [];

/**
 * Background-deselect decision for FILL authoring clicks reaching the page container.
 *
 * A press that STARTED on a field must never deselect, even when the browser
 * retargets the click: selecting a field mounts the properties sidebar, the
 * flex layout re-centers the page, and if the pointer is still held down the
 * widget slides away — mouseup lands on the text layer/canvas and the browser
 * dispatches `click` on the nearest common ancestor (this container) with
 * `target === currentTarget`. Treating that as "empty canvas" wrongly cleared
 * the just-set selection (select flicker). Genuine empty-canvas presses always
 * target a covering child (canvas / text span / annotation svg), never the
 * container itself, so `target === currentTarget` can only be a retargeted
 * click and must be ignored. The `closest` check is a safety net for any
 * field press that ever reaches this handler without stopPropagation.
 */
export function isBackgroundDeselectTarget(target: EventTarget | null, currentTarget: EventTarget | null): boolean {
  if (target == null || target === currentTarget) return false;
  if (target instanceof HTMLElement) {
    if (
      target.closest?.(
        '[data-field-id],[data-resize-handle],[data-testid="pdf-field-move"],[data-testid="pdf-field-delete"]'
      )
    ) {
      return false;
    }
  }
  return true;
}

function PdfPageInner({
  pdf,
  pageIndex,
  fields,
  annotations = EMPTY_ANNOTATIONS,
  mode,
  selectedFieldId,
  onFieldSelect,
  onFieldAdd,
  onFieldDelete,
  onFieldMove,
  onFieldResize,
  fillValues,
  fillActiveFieldId,
  onFillFieldValueChange,
  onFillFieldFocus,
  onFillTabKey,
  onFillSetFieldRef,
  onFillClearActiveField,
  width: propWidth,
  zoom = 1,
  onPageDimensionsChange,
  annotationTool = 'SELECT',
  onAnnotationAdd,
  onAnnotationUpdate,
  onAnnotationDelete,
  annotationStyles = DEFAULT_ANNOTATION_STYLES,
  eraserRadiusPx = 12,
  isStudentPreview = false,
  textLayerPage = null,
  searchHighlights = EMPTY_SEARCH_HIGHLIGHTS,
  placementRequest = null,
  onPlacementCancel,
  onTextBoxSelectionChange,
  onTextToolDisarm,
  fieldPlacementActive = false,
  onFieldPlaceAtPoint,
  authorInteractiveFields = false,
  nightMode = false,
  suggestedFields = EMPTY_SUGGESTED_FIELDS,
  suggestedLines = EMPTY_SUGGESTED_LINES,
  onSuggestionFieldAccept,
  onSuggestionFieldReject,
  onSuggestionLineAccept,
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

  const pageAnnotations = useMemo(
    () => (annotations ?? []).filter((a) => a.pageIndex === pageIndex),
    [annotations, pageIndex]
  );

  // Authoring lives only in FILL; DESIGN and VIEW never mutate fields/text.
  const isAuthoringMode = mode === 'FILL' && authorInteractiveFields;
  const isStrokeActive = (annotationTool === 'PENCIL' || annotationTool === 'BRUSH') && isAuthoringMode;
  const isEraserActive = annotationTool === 'ERASER' && isAuthoringMode;
  const isTextActive = annotationTool === 'TEXT_BOX' && isAuthoringMode && !isStudentPreview && !fieldPlacementActive;
  // Existing TEXT_BOX blocks stay interactive for authors in FILL authoring.
  const isTextBoxAuthorEditable = isAuthoringMode && !isStudentPreview && !fieldPlacementActive;
  const isAnnotationActive = isStrokeActive || isEraserActive || isTextActive || fieldPlacementActive;
  const strokeTool = annotationTool === 'BRUSH' ? 'BRUSH' : 'PENCIL';
  const [activeStroke, setActiveStroke] = useState<{ points: { x: number; y: number }[]; color: string; width: number; opacity: number } | null>(null);
  const fieldPlacementClickSuppressRef = useRef(0);

  const nextSortOrder = useMemo(() => {
    if (!annotations || annotations.length === 0) return 0;
    return Math.max(...annotations.map((a) => a.sortOrder)) + 1;
  }, [annotations]);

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
    const vp = page.getViewport({ scale });
    setViewport(vp);
    const bounds = pdfPageDimensions(vp);
    onPageDimensionsChange?.(pageIndex, bounds.width, bounds.height, bounds);
  }, [responsiveWidth, pageIndex, onPageDimensionsChange]);

  // Always enable pointer-events and text selection on the PDF.js native text layer
  // so that browser Selection API can create Ranges when users drag over text
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const textLayer = container.querySelector('.react-pdf__Page__textContent') as HTMLElement | null;
    if (textLayer) {
      textLayer.style.pointerEvents = 'auto';
      textLayer.style.userSelect = 'text';
      textLayer.style.webkitUserSelect = 'text';
      textLayer.style.zIndex = '1';
      textLayer.style.position = 'absolute';
    }
  }, [viewport]);

  const handlePageLoad = useCallback(
    (page: PDFPageProxy) => {
      pageProxyRef.current = page;
      const vp = (() => {
        if (responsiveWidth != null && responsiveWidth > 0) {
          const base = page.getViewport({ scale: 1 });
          const scale = responsiveWidth / base.width;
          return page.getViewport({ scale });
        }
        return page.getViewport({ scale: DEFAULT_PDF_SCALE });
      })();
      setViewport(vp);
      const bounds = pdfPageDimensions(vp);
      onPageDimensionsChange?.(pageIndex, bounds.width, bounds.height, bounds);
    },
    [pageIndex, responsiveWidth, onPageDimensionsChange]
  );

  const handleDragStart = useCallback(
    (e: React.MouseEvent) => {
      if (!isAuthoringMode || isStudentPreview) return;
      if (isAnnotationActive) return;
      // Existing TEXT_BOX blocks stay interactive even when the one-shot Т
      // tool is disarmed: a press on a box must never start field creation.
      if ((e.target as HTMLElement | null)?.closest?.('[data-text-box-id]')) return;
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      setIsDragging(true);
      setDragStart({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      setDragCurrent({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    },
    [isAuthoringMode, isAnnotationActive, isStudentPreview]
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

      if (pdfRect.width < MIN_FIELD_WIDTH || pdfRect.height < MIN_FIELD_HEIGHT) return;

      const pageBounds = pdfPageDimensions(viewport);
      const clamped = clampRectToPage(pdfRect, pageBounds);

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
      if (isAuthoringMode) {
        if (isBackgroundDeselectTarget(e.target, e.currentTarget)) onFieldSelect(null);
      }
    },
    [isAuthoringMode, onFieldSelect]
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
        data-pdf-night={nightMode ? 'on' : undefined}
        style={{
          position: 'relative',
          display: 'inline-block',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          cursor: isAnnotationActive ? (isEraserActive ? 'none' : isTextActive ? 'text' : 'crosshair') : isAuthoringMode ? 'crosshair' : 'default',
          touchAction: isAnnotationActive ? 'none' : undefined,
          userSelect: isAnnotationActive ? 'none' : undefined,
          colorScheme: 'light',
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
          renderTextLayer={!textLayerPage || textLayerPage.lines.length === 0}
          onLoadSuccess={handlePageLoad}
        />
        {/* Backend TextLayer overlay (selectable, transparent) — below fields, above PDF */}
        {viewport && textLayerPage && textLayerPage.lines.length > 0 && (
          <TextLayerOverlay page={textLayerPage} viewport={viewport} />
        )}
      {/* Stacking: PDF canvas (Page) → TextLayer → AnnotationLayer → FieldOverlay + Pencil interaction topmost */}
      {viewport && (
        <PdfAnnotationLayer
          annotations={[...pageAnnotations, ...searchHighlights.filter((h) => h.pageIndex === pageIndex)]}
          viewport={viewport}
          activeStroke={activeStroke}
        />
      )}
      {viewport && (isTextActive || pageAnnotations.some((a) => a.type === 'TEXT_BOX')) && onAnnotationAdd && onAnnotationUpdate && onAnnotationDelete && annotationStyles && (
        <PdfTextAnnotationLayer
          viewport={viewport}
          pageIndex={pageIndex}
          containerRef={containerRef}
          annotations={pageAnnotations}
          enabled={isTextBoxAuthorEditable}
          style={{ color: annotationStyles.TEXT_BOX.color, fontSize: annotationStyles.TEXT_BOX.width }}
          sortOrderBase={nextSortOrder}
          onCommit={onAnnotationAdd}
          onUpdate={onAnnotationUpdate}
          onDelete={onAnnotationDelete}
          placementRequest={placementRequest}
          onPlacementCancel={onPlacementCancel}
          onSelectionChange={onTextBoxSelectionChange}
          clickToCreate={isTextActive}
          onRequestDisarm={onTextToolDisarm}
          autoSelectSingleton={false}
        />
      )}
      {viewport && isAuthoringMode && fieldPlacementActive && onFieldPlaceAtPoint && (
        <div
          data-testid="pdf-field-placement-layer"
          data-field-placement-layer
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            fieldPlacementClickSuppressRef.current = Date.now() + 400;
            const rect = e.currentTarget.getBoundingClientRect();
            const point = viewportPointToPdfPoint(
              { x: e.clientX - rect.left, y: e.clientY - rect.top },
              viewport,
            );
            onFieldPlaceAtPoint(pageIndex, point);
          }}
          onClick={(e) => {
            if (Date.now() <= fieldPlacementClickSuppressRef.current) return;
            if (e.button !== 0) return;
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const point = viewportPointToPdfPoint(
              { x: e.clientX - rect.left, y: e.clientY - rect.top },
              viewport,
            );
            onFieldPlaceAtPoint(pageIndex, point);
          }}
          style={{
            position: 'absolute',
            inset: 0,
            cursor: 'crosshair',
            touchAction: 'none',
            zIndex: 4,
          }}
        />
      )}
      {viewport && isStrokeActive && onAnnotationAdd && annotationStyles && (
        <PdfStrokeInteractionLayer
          tool={strokeTool}
          viewport={viewport}
          pageIndex={pageIndex}
          containerRef={containerRef}
          enabled={isStrokeActive}
          sortOrderBase={nextSortOrder}
          style={annotationStyles[strokeTool]}
          onActiveStrokeChange={setActiveStroke}
          onCommit={onAnnotationAdd}
        />
      )}
      {viewport && isEraserActive && onAnnotationDelete && (
        <PdfEraserInteractionLayer
          viewport={viewport}
          pageIndex={pageIndex}
          containerRef={containerRef}
          enabled={isEraserActive}
          annotations={annotations}
          radiusPx={eraserRadiusPx}
          onDelete={onAnnotationDelete}
        />
      )}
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
          authorInteractiveFields={authorInteractiveFields}
          onFieldMove={onFieldMove}
          onFieldResize={onFieldResize}
          onFieldDelete={onFieldDelete}
          nightMode={nightMode}
        />
      )}
      {viewport && mode === 'DESIGN' && (
        <div
          data-testid="pdf-design-field-frames"
          data-field-overlay
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${viewport.width}px`,
            height: `${viewport.height}px`,
            pointerEvents: 'none',
            zIndex: 2,
          }}
        >
          {pageFields.map((field) => {
            const visualRect = getFieldVisualDomRect(field.rect, viewport);
            const isCheckbox = field.type === 'CHECKBOX';
            const isTrueFalse = field.type === 'TRUE_FALSE';
            const isBox = isCheckbox || isTrueFalse;
            const isChecked = isCheckbox
              ? (fillValues[field.id] ?? field.value) === true
              : isTrueFalse && normalizeTrueFalse(fillValues[field.id] ?? field.value) === 'T';
            const textValue = typeof field.value === 'string' ? field.value : '';
            const displayText = textValue.trim() !== '' ? textValue : field.name;
            return (
              <div
                key={`design-frame-${field.id}`}
                data-field-id={field.id}
                style={{
                  position: 'absolute',
                  left: `${visualRect.left}px`,
                  top: `${visualRect.top}px`,
                  width: `${visualRect.width}px`,
                  height: `${visualRect.height}px`,
                  boxSizing: 'border-box',
                  border: isBox ? '1.5px solid #222' : '2px dashed #1976d2',
                  background: isBox ? '#fff' : 'rgba(255,255,255,0.6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: isBox ? 'center' : 'flex-start',
                  padding: isBox ? undefined : '0 4px',
                  fontSize: '10px',
                  color: isBox ? '#555' : '#1976d2',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                  pointerEvents: 'none',
                }}
              >
                {isTrueFalse
                  ? (isChecked ? '✓' : 'T/F')
                  : isCheckbox
                    ? (isChecked ? '✓' : '')
                    : displayText}
              </div>
            );
          })}
        </div>
      )}
      {viewport && mode === 'VIEW' && (
        <div
          data-testid="pdf-view-field-values"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${viewport.width}px`,
            height: `${viewport.height}px`,
            pointerEvents: 'none',
            zIndex: 2,
          }}
        >
          {pageFields.map((field) => {
            if (field.type === 'TEXT') {
              const textValue = typeof field.value === 'string' ? field.value : '';
              const overrideValue = fillValues[field.id];
              const displayValue = typeof overrideValue === 'string' ? overrideValue : textValue;
              if (!displayValue) return null;
              const visualRect = getFieldVisualDomRect(field.rect, viewport);
              const scaledDefault = DEFAULT_PDF_FIELD_FONT_SIZE_PT * viewport.scale;
              const scaledField = field.fontSize != null ? field.fontSize * viewport.scale : scaledDefault;
              const fontSizePx = fillTextFontPx(visualRect.height, scaledField);
              const previewColor = resolveFillTextColor(field.textColor, nightMode);
              const multiline = isMultilineTextField(field);
              return (
                <div
                  key={`view-value-${field.id}`}
                  data-field-id={field.id}
                  data-view-field-value
                  aria-label={field.name}
                  style={{
                    position: 'absolute',
                    left: `${visualRect.left}px`,
                    top: `${visualRect.top}px`,
                    width: `${visualRect.width}px`,
                    height: `${visualRect.height}px`,
                    boxSizing: 'border-box',
                    pointerEvents: 'none',
                    zIndex: 2,
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: previewColor,
                    paddingTop: 2,
                    paddingRight: 6,
                    paddingBottom: 2,
                    paddingLeft: 6,
                    lineHeight: 1.2,
                    fontSize: `${fontSizePx}px`,
                    fontFamily: 'Helvetica, Arial, sans-serif',
                    overflow: 'hidden',
                    whiteSpace: multiline ? 'pre-wrap' : 'nowrap',
                    overflowWrap: multiline ? 'break-word' : undefined,
                    wordBreak: multiline ? 'break-word' : undefined,
                    textOverflow: multiline ? 'clip' : 'ellipsis',
                    display: 'flex',
                    alignItems: multiline ? 'flex-start' : 'center',
                    justifyContent: multiline ? 'flex-start' : undefined,
                  }}
                >
                  {displayValue}
                </div>
              );
            }
            if (field.type === 'CHECKBOX' || field.type === 'TRUE_FALSE') {
              const value = fillValues[field.id] ?? field.value;
              const isChecked =
                field.type === 'CHECKBOX'
                  ? value === true
                  : normalizeTrueFalse(value) === 'T';
              if (!isChecked) return null;
              const visualRect = getFieldVisualDomRect(field.rect, viewport);
              const checkColor =
                field.type === 'CHECKBOX' ? '#16a34a' : TRUE_FALSE_COLORS.T;
              const boxSize = Math.min(visualRect.width, visualRect.height);
              return (
                <div
                  key={`view-value-${field.id}`}
                  data-field-id={field.id}
                  data-view-field-value
                  aria-label={field.name}
                  style={{
                    position: 'absolute',
                    left: `${visualRect.left}px`,
                    top: `${visualRect.top}px`,
                    width: `${visualRect.width}px`,
                    height: `${visualRect.height}px`,
                    boxSizing: 'border-box',
                    pointerEvents: 'none',
                    zIndex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: `${Math.max(10, boxSize * 0.55)}px`,
                    color: checkColor,
                    fontFamily: 'Helvetica, Arial, sans-serif',
                  }}
                >
                  ✓
                </div>
              );
            }
            return null;
          })}
        </div>
      )}
      {viewport && isAuthoringMode && (suggestedFields.length > 0 || suggestedLines.length > 0) && onSuggestionFieldAccept && onSuggestionFieldReject && onSuggestionLineAccept && (
        <PdfSuggestionOverlay
          pageIndex={pageIndex}
          viewport={viewport}
          fields={suggestedFields}
          lines={suggestedLines}
          onAcceptField={onSuggestionFieldAccept}
          onRejectField={onSuggestionFieldReject}
          onAcceptLine={onSuggestionLineAccept}
          onFieldBodyClick={onSuggestionFieldAccept}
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

export const PdfPage = memo(PdfPageInner);

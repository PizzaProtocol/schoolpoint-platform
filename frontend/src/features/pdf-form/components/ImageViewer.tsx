import React from 'react';
import type { EditorMode, PdfExerciseField } from '../model/types';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from '../model/annotationTypes';
import { DEFAULT_ANNOTATION_STYLES } from '../model/annotationTypes';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import type { TextPage } from '../api/textLayerClient';
import { ImagePage } from './ImagePage';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';

interface ImageViewerProps {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  fields: PdfExerciseField[];
  annotations?: PdfAnnotation[];
  mode: EditorMode;
  selectedFieldId: string | null;
  sourcePageIndices?: number[] | null;
  currentPageIndex?: number;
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
  zoom?: number;
  onPageDimensionsChange?: (pageIndex: number, width: number, height: number) => void;
  annotationTool?: AnnotationTool;
  onAnnotationAdd?: (annotation: PdfAnnotation) => void;
  onAnnotationUpdate?: (annotation: PdfAnnotation) => void;
  onAnnotationDelete?: (annotationId: string) => void;
  annotationStyles?: { PENCIL: AnnotationStyle; BRUSH: AnnotationStyle; TEXT_BOX: AnnotationStyle };
  eraserRadiusPx?: number;
  isStudentPreview?: boolean;
  onOpenAnswerSettings?: (fieldId: string) => void;
  /** Field type created by DESIGN drag. Defaults to TEXT. */
  designFieldType?: 'TEXT' | 'CHECKBOX';
  /** Active DESIGN field tool (Phase 9 M3.5). Null keeps legacy designFieldType behavior. */
  designTool?: 'SELECT' | 'TEXT' | 'CHECKBOX' | null;
  /** Allow PENCIL/BRUSH/HIGHLIGHT/ERASER in DESIGN (Phase 9 M3.5 card toolbar). */
  allowDesignAnnotations?: boolean;
  /** OCR text layer page in canonical image pixels (top-left origin). */
  textLayerPage?: TextPage | null;
  /** Ephemeral search highlights. Render-only: never persisted or erased. */
  searchHighlights?: PdfAnnotation[];
  /** Programmatic TEXT_BOX placement (toolbar instant-create). Null = no request. */
  placementRequest?: TextBoxPlacementRequest | null;
  /** Fired when a programmatic placement is cancelled via Escape. */
  onPlacementCancel?: () => void;
  /** Mirrors the selected TEXT_BOX upward (toolbar shows its font size/color). */
  onTextBoxSelectionChange?: (annotationId: string | null) => void;
}

export function ImageViewer({
  imageUrl,
  imageWidth,
  imageHeight,
  fields,
  annotations = [],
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
  onOpenTextSettings,
  zoom = 1,
  onPageDimensionsChange,
  annotationTool = 'SELECT',
  onAnnotationAdd,
  onAnnotationUpdate,
  onAnnotationDelete,
  annotationStyles = DEFAULT_ANNOTATION_STYLES,
  eraserRadiusPx = 12,
  isStudentPreview = false,
  onOpenAnswerSettings,
  designFieldType = 'TEXT',
  designTool = null,
  allowDesignAnnotations = false,
  textLayerPage = null,
  searchHighlights = [],
  placementRequest = null,
  onPlacementCancel,
  onTextBoxSelectionChange,
}: ImageViewerProps): React.JSX.Element {
  return (
    <div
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
      <ImagePage
        imageUrl={imageUrl}
        imageWidth={imageWidth}
        imageHeight={imageHeight}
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
        onOpenTextSettings={onOpenTextSettings}
        zoom={zoom}
        onPageDimensionsChange={onPageDimensionsChange}
        annotationTool={annotationTool}
        onAnnotationAdd={onAnnotationAdd}
        onAnnotationUpdate={onAnnotationUpdate}
        onAnnotationDelete={onAnnotationDelete}
        annotationStyles={annotationStyles}
        eraserRadiusPx={eraserRadiusPx}
        isStudentPreview={isStudentPreview}
        onOpenAnswerSettings={onOpenAnswerSettings}
        designFieldType={designFieldType}
        designTool={designTool}
        allowDesignAnnotations={allowDesignAnnotations}
        textLayerPage={textLayerPage}
        searchHighlights={searchHighlights}
        placementRequest={placementRequest}
        onPlacementCancel={onPlacementCancel}
        onTextBoxSelectionChange={onTextBoxSelectionChange}
      />
    </div>
  );
}

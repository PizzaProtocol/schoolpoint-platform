import React from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfPoint, PdfAnnotation, AnnotationStyle } from '../model/annotationTypes';
import { PdfStrokeInteractionLayer } from './PdfStrokeInteractionLayer';
import { DEFAULT_ANNOTATION_STYLES } from '../model/annotationTypes';

interface Props {
  viewport: PageViewport;
  pageIndex: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
  sortOrderBase: number;
  style?: AnnotationStyle;
  onActiveStrokeChange: (stroke: { points: PdfPoint[]; color: string; width: number; opacity: number } | null) => void;
  onCommit: (annotation: PdfAnnotation) => void;
}

/**
 * Backward compat wrapper — delegates to shared PdfStrokeInteractionLayer with tool=PENCIL.
 */
export function PdfPencilInteractionLayer(props: Props): React.JSX.Element | null {
  return <PdfStrokeInteractionLayer tool="PENCIL" style={props.style ?? DEFAULT_ANNOTATION_STYLES.PENCIL} {...props} />;
}

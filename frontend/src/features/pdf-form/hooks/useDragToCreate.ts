import { useCallback, useRef, useState } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfExerciseField, PdfRect } from '../model/types';
import { domRectToPdfRect } from '../pdf/pdfCoordinates';

interface UseDragToCreateResult {
  isDragging: boolean;
  onDragStart: (e: React.MouseEvent) => void;
  onDragMove: (e: React.MouseEvent) => void;
  onDragEnd: (e: React.MouseEvent) => PdfExerciseField | null;
}

interface UseDragToCreateProps {
  viewport: PageViewport;
  pageIndex: number;
  enabled: boolean;
}

export function useDragToCreate({
  viewport,
  pageIndex,
  enabled,
}: UseDragToCreateProps): UseDragToCreateResult {
  const [isDragging, setIsDragging] = useState(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);

  const onDragStart = useCallback(
    (e: React.MouseEvent) => {
      if (!enabled) return;
      e.preventDefault();
      setIsDragging(true);
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      startPos.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    },
    [enabled]
  );

  const onDragMove = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    (_e: React.MouseEvent) => {
      if (!isDragging) return;
    },
    [isDragging]
  );

  const onDragEnd = useCallback(
    (e: React.MouseEvent): PdfExerciseField | null => {
      if (!isDragging || !startPos.current) {
        setIsDragging(false);
        return null;
      }

      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const endX = e.clientX - rect.left;
      const endY = e.clientY - rect.top;

      const domRect = {
        left: Math.min(startPos.current.x, endX),
        top: Math.min(startPos.current.y, endY),
        width: Math.abs(endX - startPos.current.x),
        height: Math.abs(endY - startPos.current.y),
      };

      setIsDragging(false);
      startPos.current = null;

      if (domRect.width < 5 || domRect.height < 5) return null;

      const pdfRect: PdfRect = domRectToPdfRect(domRect, viewport);

      return {
        id: crypto.randomUUID(),
        name: `field_${crypto.randomUUID().slice(0, 8)}`,
        type: 'TEXT',
        pageIndex,
        rect: pdfRect,
        value: '',
        required: false,
        readOnly: false,
      };
    },
    [isDragging, viewport, pageIndex]
  );

  return { isDragging, onDragStart, onDragMove, onDragEnd };
}

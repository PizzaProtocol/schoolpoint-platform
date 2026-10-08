import { useMemo } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import { pdfRectToDomRect } from '../pdf/pdfCoordinates';
import type { TextPage } from '../api/textLayerClient';

interface Props {
  page: TextPage;
  viewport: PageViewport;
}

export function TextLayerOverlay({ page, viewport }: Props) {
  const words = useMemo(() => page.lines.flatMap((l) => l.words), [page]);

  return (
    <div
      className="pdf-text-layer absolute inset-0"
      style={{ pointerEvents: 'auto', zIndex: 1 }}
      data-testid="text-layer"
      data-page-index={page.pageIndex}
      aria-hidden={false}
    >
      {words.map((w) => {
        const dom = pdfRectToDomRect(w.bbox, viewport);
        return (
          <span
            key={w.id}
            style={{
              position: 'absolute',
              left: dom.left,
              top: dom.top,
              width: dom.width,
              height: dom.height,
              fontSize: dom.height * 0.8,
              lineHeight: `${dom.height}px`,
              color: 'transparent',
              pointerEvents: 'auto',
              userSelect: 'text',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
            data-word-id={w.id}
            data-text-word-id={`page:${page.pageIndex}:word:${w.id}`}
            data-page-index={page.pageIndex}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
}

export default TextLayerOverlay;

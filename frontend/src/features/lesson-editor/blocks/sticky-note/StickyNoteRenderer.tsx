import React from 'react';
import type { StickyNoteBlock } from '../../model/types';
import { STICKY_NOTE_COLORS } from '../../model/constants';

const TEXT_COLOR = '#1A1A1A';

export interface StickyNoteRendererProps {
  block: StickyNoteBlock;
  className?: string;
  style?: React.CSSProperties;
}

export const StickyNoteRenderer: React.FC<StickyNoteRendererProps> = ({
  block,
  className = '',
  style,
}) => {
  const { data } = block;
  const colorHex = STICKY_NOTE_COLORS[data.color]?.hex ?? STICKY_NOTE_COLORS.SUNSHINE.hex;
  const isEmpty = !data.text || data.text.trim().length === 0;

  const containerStyle: React.CSSProperties = {
    ...style,

    // Размеры
    width: data.width + 'px',
    height: data.height + 'px',
    boxSizing: 'border-box',
    position: 'relative',
    overflow: 'hidden',

    backgroundColor: colorHex,
    borderRadius: '2px',
    padding: '20px 22px',

    // Типографика
    color: TEXT_COLOR,
    fontSize: data.fontSize + 'px',
    fontWeight: data.fontWeight === 'BOLD' ? 700 : 400,
    textAlign: data.textAlign.toLowerCase() as 'left' | 'center' | 'right',
    lineHeight: 1.5,

    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
  };

  return (
    <div
      className={className}
      style={containerStyle}
      data-testid="sticky-note-renderer"
    >
      {/* Текст заметки */}
      <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%' }}>
        {isEmpty ? (
          <span style={{ opacity: 0.45, fontStyle: 'italic', userSelect: 'none' }}>
            Заметка...
          </span>
        ) : (
          data.text
        )}
      </div>
    </div>
  );
};

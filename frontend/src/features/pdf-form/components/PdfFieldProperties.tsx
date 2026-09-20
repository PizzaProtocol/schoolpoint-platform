import React, { useState, useCallback } from 'react';
import type { PdfExerciseField } from '../model/types';
import { getPdfFieldTypeLabel } from '../model/pdfFieldDisplay';

interface PdfFieldPropertiesProps {
  field: PdfExerciseField;
  onRename: (name: string) => void;
  onValueChange: (value: string) => void;
  onFontSizeChange: (size: number) => void;
  onTextColorChange: (color: string) => void;
  onDelete: () => void;
}

export function PdfFieldProperties({
  field,
  onRename,
  onValueChange,
  onFontSizeChange,
  onTextColorChange,
  onDelete,
}: PdfFieldPropertiesProps): React.JSX.Element {
  const [name, setName] = useState(field.name);
  const [fontSize, setFontSize] = useState(field.fontSize ?? 12);
  const [textColor, setTextColor] = useState(field.textColor ?? '#000000');

  const handleNameBlur = useCallback(() => {
    if (name !== field.name) {
      onRename(name);
    }
  }, [name, field.name, onRename]);

  const handleFontSizeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = Number(e.target.value);
      const clamped = Math.max(8, Math.min(48, Math.round(raw || 12)));
      setFontSize(clamped);
      onFontSizeChange(clamped);
    },
    [onFontSizeChange]
  );

  const handleTextColorChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const color = e.target.value;
      setTextColor(color);
      onTextColorChange(color);
    },
    [onTextColorChange]
  );

  return (
    <div
      style={{
        width: 220,
        borderLeft: '1px solid #e0e0e0',
        padding: 12,
        fontSize: 12,
        background: '#fafafa',
        overflowY: 'auto',
      }}
    >
      <h3 style={{ margin: '0 0 12px', fontSize: 13 }}>Свойства поля</h3>

      <div style={{ marginBottom: 8 }}>
        <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Имя поля</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={handleNameBlur}
          style={{
            width: '100%',
            padding: '4px 6px',
            border: '1px solid #ccc',
            borderRadius: 3,
            fontSize: 12,
            boxSizing: 'border-box',
          }}
        />
      </div>

      <div style={{ marginBottom: 8 }}>
        <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Тип</label>
        <div style={{ color: '#666' }}>{getPdfFieldTypeLabel(field.type)}</div>
      </div>

      {field.type === 'TEXT' && (
        <div style={{ marginBottom: 8 }}>
          <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Значение</label>
          <input
            type="text"
            value={(field.value as string) ?? ''}
            onChange={(e) => onValueChange(e.target.value)}
            placeholder="Введите значение"
            style={{
              width: '100%',
              padding: '4px 6px',
              border: '1px solid #ccc',
              borderRadius: 3,
              fontSize: 12,
              boxSizing: 'border-box',
            }}
          />
        </div>
      )}

      {field.importedFromAcroForm && (
        <div style={{ marginBottom: 8 }}>
          <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Источник</label>
          <div style={{ color: '#666' }}>Импортировано</div>
        </div>
      )}

      {field.type === 'TEXT' && (
        <>
          <div style={{ marginBottom: 8 }}>
            <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Размер шрифта</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="number"
                value={fontSize}
                onChange={handleFontSizeChange}
                min={8}
                max={48}
                style={{
                  flex: 1,
                  padding: '4px 6px',
                  border: '1px solid #ccc',
                  borderRadius: 3,
                  fontSize: 12,
                  boxSizing: 'border-box',
                }}
              />
              <span style={{ fontSize: 12, color: '#666' }}>px</span>
            </div>
          </div>
          <div style={{ marginBottom: 8 }}>
            <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Цвет текста</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="color"
                value={textColor}
                onChange={handleTextColorChange}
                style={{
                  width: 36,
                  height: 24,
                  padding: 0,
                  border: '1px solid #ccc',
                  borderRadius: 3,
                  cursor: 'pointer',
                }}
              />
              <span style={{ fontSize: 12, color: '#666', fontFamily: 'monospace' }}>{textColor}</span>
            </div>
          </div>
        </>
      )}

      <div style={{ marginBottom: 8 }}>
        <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Позиция</label>
        <div style={{ color: '#666', fontSize: 11 }}>
          X: {field.rect.x.toFixed(1)}, Y: {field.rect.y.toFixed(1)}
          <br />
          Ширина: {field.rect.width.toFixed(1)}, Высота: {field.rect.height.toFixed(1)}
        </div>
      </div>

      <button
        type="button"
        onClick={onDelete}
        aria-label="Удалить поле"
        style={{
          width: '100%',
          padding: '6px 0',
          border: '1px solid #d32f2f',
          borderRadius: 4,
          background: '#fff',
          color: '#d32f2f',
          cursor: 'pointer',
          fontSize: 12,
        }}
      >
        Удалить поле
      </button>
    </div>
  );
}

import React, { useState, useCallback } from 'react';
import type { PdfExerciseField, PdfExerciseFieldType } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import { getPdfFieldTypeLabel } from '../model/pdfFieldDisplay';

interface PdfFieldPropertiesProps {
  field: PdfExerciseField;
  onRename: (name: string) => void;
  /** @deprecated DESIGN — чисто конструктор: инпуты ответов запрещены. Оставлен для совместимости, UI не рендерит. */
  onValueChange?: (value: string | boolean) => void;
  onFontSizeChange: (size: number) => void;
  onTextColorChange: (color: string) => void;
  onDelete: () => void;
  /** Switch TEXT ⇄ CHECKBOX ⇄ TRUE_FALSE (DESIGN). Optional: surfaces without type editing omit it. */
  onTypeChange?: (type: PdfExerciseFieldType) => void;
}

const FIELD_TYPE_OPTIONS: PdfExerciseFieldType[] = ['TEXT', 'CHECKBOX', 'TRUE_FALSE'];

/**
 * Режим работы чекбокса — авторская настройка поведения поля в «Заполнении».
 * Источника истины два нет: радиогруппа пишет в существующий `type` через
 * `onTypeChange` (→ `SET_FIELD_TYPE`), поэтому персистентность (fieldType),
 * FILL-рендеринг и грейдинг работают без изменений.
 */
const CHECKBOX_MODE_OPTIONS: Array<{ value: Extract<PdfExerciseFieldType, 'CHECKBOX' | 'TRUE_FALSE'>; label: string; hint: string }> = [
  { value: 'CHECKBOX', label: 'Обычная галочка', hint: 'Стандартный чекбокс: отмечено / не отмечено' },
  { value: 'TRUE_FALSE', label: 'True / False (T / F)', hint: 'Логический элемент: пусто → T → F → пусто' },
];

export function PdfFieldProperties({
  field,
  onRename,
  onFontSizeChange,
  onTextColorChange,
  onDelete,
  onTypeChange,
}: PdfFieldPropertiesProps): React.JSX.Element {
  const [name, setName] = useState(field.name);
  const [fontSize, setFontSize] = useState(field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT);
  const [textColor, setTextColor] = useState(field.textColor ?? '#000000');

  const handleNameBlur = useCallback(() => {
    if (name !== field.name) {
      onRename(name);
    }
  }, [name, field.name, onRename]);

  const handleFontSizeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = Number(e.target.value);
      const clamped = Math.max(8, Math.min(48, Math.round(raw || DEFAULT_PDF_FIELD_FONT_SIZE_PT)));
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
        {onTypeChange ? (
          <select
            value={field.type}
            onChange={(e) => onTypeChange(e.target.value as PdfExerciseFieldType)}
            aria-label="Тип поля"
            style={{
              width: '100%',
              padding: '4px 6px',
              border: '1px solid #ccc',
              borderRadius: 3,
              fontSize: 12,
              boxSizing: 'border-box',
              background: '#fff',
            }}
          >
            {FIELD_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>{getPdfFieldTypeLabel(t)}</option>
            ))}
          </select>
        ) : (
          <div style={{ color: '#666' }}>{getPdfFieldTypeLabel(field.type)}</div>
        )}
      </div>

      {(field.importedFromAcroForm || field.detectionSource != null) && (
        <div style={{ marginBottom: 8 }}>
          <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Источник</label>
          <div style={{ color: '#666' }}>
            {field.importedFromAcroForm
              ? 'Импортировано'
              : `Детектор: ${field.detectionSource}`}
          </div>
        </div>
      )}

      {(field.type === 'CHECKBOX' || field.type === 'TRUE_FALSE') && onTypeChange && (
        <div style={{ marginBottom: 8 }} role="radiogroup" aria-label="Режим работы чекбокса">
          <span style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Режим работы чекбокса</span>
          {CHECKBOX_MODE_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 6, marginBottom: 4, cursor: 'pointer' }}
              title={opt.hint}
            >
              <input
                type="radio"
                name={`checkbox-mode-${field.id}`}
                checked={field.type === opt.value}
                onChange={() => onTypeChange(opt.value)}
                style={{ marginTop: 2 }}
              />
              <span>
                <span style={{ display: 'block' }}>{opt.label}</span>
                <span style={{ display: 'block', color: '#666', fontSize: 11 }}>{opt.hint}</span>
              </span>
            </label>
          ))}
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

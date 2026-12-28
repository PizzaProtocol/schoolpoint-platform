import React, { useState, useEffect, useCallback } from 'react';
import type { PdfExerciseField, PdfExerciseFieldType } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import { getPdfFieldTypeLabel } from '../model/pdfFieldDisplay';
import { tokens } from '../../../shared/design-system/tokens';
import { MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT, clampFontSizePt } from '../model/pdfFieldConstraints';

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
  /**
   * Restricts the type choices (and the checkbox-mode radio) to a subset.
   * Absent/undefined = all three types (Exercise default, byte-identical UI).
   * Lesson passes `['TEXT', 'CHECKBOX']` because TRUE_FALSE is not part of
   * the lesson content model (`block-pdf.json` enum).
   */
  allowedTypes?: readonly PdfExerciseFieldType[];
  /**
   * Panel appearance follows PDF Night Mode, passed EXPLICITLY by the surface
   * (`PdfEditorCore` forwards its existing `usePdfNightMode().enabled` — no
   * second night-state source lives here). Absent/false = the original light
   * panel byte-for-byte, so every current caller (incl. the Exercise
   * fullscreen editor) is unchanged. Pure presentation: field data, callbacks
   * and editing behavior are untouched.
   */
  nightMode?: boolean;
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
  allowedTypes,
  nightMode = false,
}: PdfFieldPropertiesProps): React.JSX.Element {
  const [name, setName] = useState(field.name);
  const [isEditingName, setIsEditingName] = useState(false);
  const [fontSizeInput, setFontSizeInput] = useState(
    String(field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT),
  );
  const [textColor, setTextColor] = useState(field.textColor ?? '#000000');
  const typeOptions: readonly PdfExerciseFieldType[] = allowedTypes ?? FIELD_TYPE_OPTIONS;
  /**
   * Legacy/historic field type (e.g. TRUE_FALSE authored in Exercise) that
   * the current surface does not offer. Rendered as a disabled locked
   * option — never merged into `typeOptions`, never re-selectable.
   */
  const isCurrentTypeAllowed = typeOptions.includes(field.type);

  /**
   * Both callers (`PdfEditorCore`, `InteractivePdfFullscreenEditor`) reuse
   * this panel without `key={field.id}` remount, so local state is reset
   * strictly on `field.id` change — never on property edits — to avoid
   * leaking one field's draft into the next while preserving in-progress
   * user input for the current field.
   */
  const fieldId = field.id;
  useEffect(() => {
    setName(field.name);
    setIsEditingName(false);
    setFontSizeInput(String(field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT));
    setTextColor(field.textColor ?? '#000000');
    // Intentionally synced by identity only: property changes must not
    // discard the user's uncommitted input (see comment above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldId]);

  const handleNameBlur = useCallback(() => {
    setIsEditingName(false);
    if (name !== field.name) {
      onRename(name);
    }
  }, [name, field.name, onRename]);

  /**
   * Deferred font-size commit (6–72 pt): typing only edits the local
   * string, so the value can be freely cleared/retyped. Invalid or empty
   * input resyncs from `field.fontSize` without notifying the editor.
   */
  const commitFontSizeInput = useCallback(() => {
    const trimmed = fontSizeInput.trim();
    const parsed = trimmed === '' ? NaN : Number(trimmed);
    const current = field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT;
    if (!Number.isFinite(parsed)) {
      setFontSizeInput(String(current));
      return;
    }
    const clamped = clampFontSizePt(parsed);
    setFontSizeInput(String(clamped));
    if (clamped !== current) {
      onFontSizeChange(clamped);
    }
  }, [fontSizeInput, field.fontSize, onFontSizeChange]);

  const handleFontSizeKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        commitFontSizeInput();
        e.currentTarget.blur();
      }
    },
    [commitFontSizeInput]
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
      className={nightMode ? 'pdf-field-props' : undefined}
      data-pdf-night={nightMode ? 'on' : undefined}
      style={{
        width: 220,
        borderLeft: `1px solid ${nightMode ? tokens.dark.border : '#e0e0e0'}`,
        padding: 12,
        fontSize: 12,
        background: nightMode ? tokens.dark.bgSecondary : '#fafafa',
        overflowY: 'auto',
      }}
    >
      <h3 style={{ margin: '0 0 12px', fontSize: 13 }}>Свойства поля</h3>

      <div style={{ marginBottom: 8 }}>
        <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Имя поля</label>
        <input
          type="text"
          value={name}
          data-name-editing={isEditingName ? 'true' : undefined}
          onFocus={() => setIsEditingName(true)}
          onChange={(e) => {
            setIsEditingName(true);
            setName(e.target.value);
          }}
          onBlur={handleNameBlur}
          style={{
            width: '100%',
            padding: '4px 6px',
            border: nightMode ? '1px solid rgba(255, 255, 255, 0.22)' : '1px solid #ccc',
            borderRadius: 3,
            fontSize: 12,
            boxSizing: 'border-box',
            background: nightMode ? tokens.dark.bgElevated : undefined,
            color: nightMode ? tokens.dark.textPrimary : undefined,
          }}
        />
      </div>

      <div style={{ marginBottom: 8 }}>
        <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Тип</label>
        {onTypeChange ? (
          <>
            <select
              value={field.type}
              onChange={(e) => onTypeChange(e.target.value as PdfExerciseFieldType)}
              aria-label="Тип поля"
              style={{
                width: '100%',
                padding: '4px 6px',
                border: nightMode ? '1px solid rgba(255, 255, 255, 0.22)' : '1px solid #ccc',
                borderRadius: 3,
                fontSize: 12,
                boxSizing: 'border-box',
                background: nightMode ? tokens.dark.bgElevated : '#fff',
                color: nightMode ? tokens.dark.textPrimary : undefined,
              }}
            >
              {typeOptions.map((t) => (
                <option key={t} value={t}>{getPdfFieldTypeLabel(t)}</option>
              ))}
              {!isCurrentTypeAllowed && (
                <option value={field.type} disabled>
                  {`${getPdfFieldTypeLabel(field.type)} (недоступно)`}
                </option>
              )}
            </select>
            {!isCurrentTypeAllowed && (
              <div style={{ color: nightMode ? tokens.dark.textSecondary : '#666', fontSize: 11, marginTop: 2 }}>
                Этот тип недоступен в уроке — выберите «Текст» или «Флажок».
              </div>
            )}
          </>
        ) : (
          <div style={{ color: nightMode ? tokens.dark.textSecondary : '#666' }}>{getPdfFieldTypeLabel(field.type)}</div>
        )}
      </div>

      {(field.importedFromAcroForm || field.detectionSource != null) && (
        <div style={{ marginBottom: 8 }}>
          <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Источник</label>
          <div style={{ color: nightMode ? tokens.dark.textSecondary : '#666' }}>
            {field.importedFromAcroForm
              ? 'Импортировано'
              : `Детектор: ${field.detectionSource}`}
          </div>
        </div>
      )}

      {(field.type === 'CHECKBOX' || field.type === 'TRUE_FALSE') && onTypeChange && typeOptions.includes('TRUE_FALSE') && (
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
                <span style={{ display: 'block', color: nightMode ? tokens.dark.textSecondary : '#666', fontSize: 11 }}>{opt.hint}</span>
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
                value={fontSizeInput}
                onChange={(e) => setFontSizeInput(e.target.value)}
                onBlur={commitFontSizeInput}
                onKeyDown={handleFontSizeKeyDown}
                aria-label="Размер шрифта"
                min={MIN_FONT_SIZE_PT}
                max={MAX_FONT_SIZE_PT}
                style={{
                  flex: 1,
                  padding: '4px 6px',
                  border: nightMode ? '1px solid rgba(255, 255, 255, 0.22)' : '1px solid #ccc',
                  borderRadius: 3,
                  fontSize: 12,
                  boxSizing: 'border-box',
                  background: nightMode ? tokens.dark.bgElevated : undefined,
                  color: nightMode ? tokens.dark.textPrimary : undefined,
                }}
              />
              <span style={{ fontSize: 12, color: nightMode ? tokens.dark.textSecondary : '#666' }}>px</span>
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
                  border: nightMode ? '1px solid rgba(255, 255, 255, 0.22)' : '1px solid #ccc',
                  borderRadius: 3,
                  cursor: 'pointer',
                }}
              />
              <span style={{ fontSize: 12, color: nightMode ? tokens.dark.textSecondary : '#666', fontFamily: 'monospace' }}>{textColor}</span>
            </div>
          </div>
        </>
      )}

      <div style={{ marginBottom: 8 }}>
        <label style={{ display: 'block', marginBottom: 2, fontWeight: 600 }}>Позиция</label>
        <div style={{ color: nightMode ? tokens.dark.textSecondary : '#666', fontSize: 11 }}>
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
          border: nightMode ? `1px solid ${tokens.semantic.error}` : '1px solid #d32f2f',
          borderRadius: 4,
          background: nightMode ? tokens.dark.bgElevated : '#fff',
          color: nightMode ? tokens.semantic.error : '#d32f2f',
          cursor: 'pointer',
          fontSize: 12,
        }}
      >
        Удалить поле
      </button>
    </div>
  );
}

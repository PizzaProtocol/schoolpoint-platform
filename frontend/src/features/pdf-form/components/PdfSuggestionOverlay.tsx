import React, { useState } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import { Box, Button, Typography } from '@mui/material';
import type { PdfExerciseField, PdfSuggestedLine } from '../model/types';
import { pdfRectToDomRect } from '../pdf/pdfCoordinates';
import { candidateTypeLabel, DETECTED_LINE_FIELD_HEIGHT_PT } from '../model/detectionSuggestions';

/** Keep inline badges/actions visible only while the page has few hints. */
export const SUGGESTION_DETAILS_ALWAYS_VISIBLE_MAX = 6;

export interface PdfSuggestionOverlayProps {
  pageIndex: number;
  viewport: PageViewport;
  fields: PdfExerciseField[];
  lines: PdfSuggestedLine[];
  onAcceptField: (fieldId: string) => void;
  onRejectField: (fieldId: string) => void;
  onAcceptLine: (lineId: string) => void;
  /** Optional 1-click accept on the suggestion body (FILL mode). */
  onFieldBodyClick?: (fieldId: string) => void;
}

/**
 * E5.1 ghost layer: transient detector suggestions rendered above the page.
 * Visually distinct (amber dashed) from real fields; each suggestion carries a
 * candidateType badge and explicit Accept/Reject controls. Never persisted
 * until accepted through MERGE_DETECTED_FIELDS.
 *
 * With many suggestions (20-100+) permanent badges/buttons would cover the
 * whole page, so the calm state renders only a light translucent contour.
 * Badge + actions appear on hover or after selecting the suggestion; when the
 * page has only a few hints they stay visible immediately for convenience.
 */
export function PdfSuggestionOverlay({
  pageIndex,
  viewport,
  fields,
  lines,
  onAcceptField,
  onRejectField,
  onAcceptLine,
  onFieldBodyClick,
}: PdfSuggestionOverlayProps): React.JSX.Element | null {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pageFields = fields.filter((f) => f.pageIndex === pageIndex);
  const pageLines = lines.filter((line) => line.page === pageIndex);
  if (pageFields.length === 0 && pageLines.length === 0) return null;

  const totalCount = pageFields.length + pageLines.length;
  const compact = totalCount > SUGGESTION_DETAILS_ALWAYS_VISIBLE_MAX;
  const isExpanded = (key: string): boolean =>
    !compact || hoveredId === key || selectedId === key;

  return (
    <div
      data-testid="pdf-suggestion-overlay"
      data-page-index={pageIndex}
      data-compact={compact ? 'true' : 'false'}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        pointerEvents: 'none',
        zIndex: 6,
      }}
    >
      {pageFields.map((field) => {
        const key = `field:${field.id}`;
        const expanded = isExpanded(key);
        const domRect = pdfRectToDomRect(field.rect, viewport);
        const label = candidateTypeLabel(field.detectionCandidateType);
        return (
          <div
            key={field.id}
            data-testid={`pdf-suggestion-${field.id}`}
            data-suggestion-field-id={field.id}
            data-expanded={expanded ? 'true' : 'false'}
            {...(field.detectionCandidateType ? { 'data-candidate-type': field.detectionCandidateType } : {})}
            onMouseEnter={() => setHoveredId(key)}
            onMouseLeave={() => setHoveredId((prev) => (prev === key ? null : prev))}
            onClick={(e) => {
              e.stopPropagation();
              if (onFieldBodyClick) {
                onFieldBodyClick(field.id);
                return;
              }
              setSelectedId((prev) => (prev === key ? null : key));
            }}
            style={{
              position: 'absolute',
              left: domRect.left,
              top: domRect.top,
              width: Math.max(domRect.width, 24),
              height: Math.max(domRect.height, 18),
              boxSizing: 'border-box',
              border: expanded ? '2px dashed #d97706' : '1.5px dashed rgba(217, 119, 6, 0.55)',
              background: expanded ? 'rgba(251, 191, 36, 0.18)' : 'rgba(251, 191, 36, 0.06)',
              borderRadius: 3,
              pointerEvents: 'auto',
              cursor: 'pointer',
            }}
          >
            {expanded && label && (
              <span
                data-testid={`pdf-suggestion-badge-${field.id}`}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: -18,
                  padding: '1px 5px',
                  fontSize: 10,
                  lineHeight: '14px',
                  whiteSpace: 'nowrap',
                  color: '#78350f',
                  background: '#fde68a',
                  border: '1px solid #d97706',
                  borderRadius: 3,
                  pointerEvents: 'none',
                }}
              >
                {label}
              </span>
            )}
            {expanded && (
              <div
                data-testid={`pdf-suggestion-actions-${field.id}`}
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: -22,
                  display: 'flex',
                  gap: 2,
                  pointerEvents: 'auto',
                  zIndex: 7,
                }}
              >
                <button
                  type="button"
                  data-testid={`pdf-suggestion-accept-${field.id}`}
                  aria-label="Принять"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAcceptField(field.id);
                  }}
                  style={{
                    fontSize: 10,
                    lineHeight: 1,
                    padding: '3px 5px',
                    cursor: 'pointer',
                    border: '1px solid #15803d',
                    background: '#dcfce7',
                    color: '#166534',
                    borderRadius: 3,
                  }}
                >
                  Принять
                </button>
                <button
                  type="button"
                  data-testid={`pdf-suggestion-reject-${field.id}`}
                  aria-label="Отклонить"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRejectField(field.id);
                  }}
                  style={{
                    fontSize: 10,
                    lineHeight: 1,
                    padding: '3px 5px',
                    cursor: 'pointer',
                    border: '1px solid #b91c1c',
                    background: '#fee2e2',
                    color: '#991b1b',
                    borderRadius: 3,
                  }}
                >
                  Отклонить
                </button>
              </div>
            )}
          </div>
        );
      })}

      {pageLines.map((line) => {
        const key = `line:${line.id}`;
        const expanded = isExpanded(key);
        const domRect = pdfRectToDomRect(
          {
            x: line.x0,
            y: line.y,
            width: line.x1 - line.x0,
            height: DETECTED_LINE_FIELD_HEIGHT_PT,
          },
          viewport,
        );
        return (
          <div
            key={line.id}
            data-testid={`pdf-suggestion-line-${line.id}`}
            data-suggestion-line-id={line.id}
            data-expanded={expanded ? 'true' : 'false'}
            onMouseEnter={() => setHoveredId(key)}
            onMouseLeave={() => setHoveredId((prev) => (prev === key ? null : prev))}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedId((prev) => (prev === key ? null : key));
            }}
            style={{
              position: 'absolute',
              left: domRect.left,
              top: domRect.top,
              width: Math.max(domRect.width, 24),
              height: Math.max(domRect.height, 18),
              boxSizing: 'border-box',
              borderBottom: expanded
                ? '2px dashed #16a34a'
                : '1.5px dashed rgba(22, 163, 74, 0.55)',
              background: expanded ? 'rgba(22, 163, 74, 0.08)' : 'transparent',
              pointerEvents: 'auto',
              cursor: 'pointer',
            }}
          >
            {expanded && (
              <span
                data-testid={`pdf-suggestion-line-badge-${line.id}`}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: -18,
                  padding: '1px 5px',
                  fontSize: 10,
                  lineHeight: '14px',
                  whiteSpace: 'nowrap',
                  color: '#166534',
                  background: '#dcfce7',
                  border: '1px solid #16a34a',
                  borderRadius: 3,
                  pointerEvents: 'none',
                }}
              >
                Линия
              </span>
            )}
            {expanded && (
              <button
                type="button"
                data-testid={`pdf-suggestion-line-create-${line.id}`}
                aria-label="Создать поле на линии"
                onClick={(e) => {
                  e.stopPropagation();
                  onAcceptLine(line.id);
                }}
                style={{
                  position: 'absolute',
                  right: 0,
                  top: -20,
                  fontSize: 10,
                  lineHeight: 1,
                  padding: '3px 5px',
                  cursor: 'pointer',
                  border: '1px solid #15803d',
                  background: '#dcfce7',
                  color: '#166534',
                  borderRadius: 3,
                  pointerEvents: 'auto',
                }}
              >
                Создать поле
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export interface PdfSuggestionActionsBarProps {
  fieldCount: number;
  lineCount: number;
  onAddAll: () => void;
  onClear: () => void;
  onReplaceNonAcroForm?: () => void;
  onGoToFill?: () => void;
  /** Current logical page (0-based) for the per-page counter/action. */
  currentPageIndex?: number;
  pageFieldCount?: number;
  pageLineCount?: number;
  onAddPage?: () => void;
}

export function PdfSuggestionActionsBar({
  fieldCount,
  lineCount,
  onAddAll,
  onClear,
  onReplaceNonAcroForm,
  onGoToFill,
  currentPageIndex,
  pageFieldCount,
  pageLineCount,
  onAddPage,
}: PdfSuggestionActionsBarProps): React.JSX.Element {
  const hasPageInfo = currentPageIndex != null;
  const pageFields = pageFieldCount ?? fieldCount;
  const pageLines = pageLineCount ?? lineCount;
  const pageSuggestions = pageFields + pageLines;
  const counterText = hasPageInfo
    ? `На стр. ${currentPageIndex + 1}: ${pageFields} новых · всего: ${fieldCount}`
      + (lineCount > 0 ? ` · пропущенных линий: ${lineCount}` : '')
    : `Найдено новых полей: ${fieldCount}`
      + (lineCount > 0 ? ` · пропущенных линий: ${lineCount}` : '');
  return (
    <Box
      data-testid="pdf-suggestion-actions"
      role="region"
      aria-label="Найденные поля"
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 1,
        px: 2,
        py: 0.75,
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: 'warning.50',
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 500, color: 'warning.dark' }}>
        {counterText}
      </Typography>
      <Box sx={{ flex: 1 }} />
      {hasPageInfo && onAddPage && (
        <Button
          size="small"
          variant="outlined"
          color="warning"
          onClick={onAddPage}
          disabled={pageSuggestions === 0}
          data-testid="pdf-suggestion-add-page"
        >
          Добавить на стр. {currentPageIndex + 1}
        </Button>
      )}
      <Button
        size="small"
        variant="contained"
        color="warning"
        onClick={onAddAll}
        disabled={fieldCount === 0}
        data-testid="pdf-suggestion-add-all"
      >
        Добавить все новые ({fieldCount})
      </Button>
      {onReplaceNonAcroForm && fieldCount > 0 && (
        <Button
          size="small"
          variant="outlined"
          color="warning"
          onClick={onReplaceNonAcroForm}
          data-testid="pdf-suggestion-replace"
        >
          Заменить автонайденные
        </Button>
      )}
      <Button
        size="small"
        variant="text"
        onClick={onClear}
        data-testid="pdf-suggestion-clear"
      >
        Очистить подсказки
      </Button>
      {onGoToFill && (
        <Button size="small" variant="text" onClick={onGoToFill}>
          Перейти к заполнению
        </Button>
      )}
    </Box>
  );
}

import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Typography, CircularProgress, Alert, Button, Skeleton } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { HelpOutline as QuestionIcon } from '@mui/icons-material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PushPinIcon from '@mui/icons-material/PushPin';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { pdfjs } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { QuestionReferenceBlock } from '../../model/types';
import { PdfPage } from '../../../pdf-form/components/PdfPage';
import { PdfViewer } from '../../../pdf-form/components/PdfViewer';
import { usePdfExerciseDocuments, pdfDocumentKeys } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import type { EditorMode, PdfExerciseField } from '../../../pdf-form/model/types';
import { usePdfFormFill } from '../../../pdf-form/hooks/usePdfFormFill';
import { usePdfFullscreenStore } from '../../model/pdfFullscreenStore';
import { PdfFieldAnswersSidebar } from './PdfFieldAnswersSidebar';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface InteractivePdfCardProps {
  block: QuestionReferenceBlock;
  exerciseId: number;
  points?: number | null;
  collapsed: boolean;
  pinned: boolean;
  onToggleCollapsed: () => void;
  onTogglePinned: () => void;
  hidePin?: boolean;
  onDelete?: () => void;
  /** Optional drag handle props — when provided header becomes draggable. */
  dragHandleProps?: {
    onPointerDown: (e: React.PointerEvent) => void;
    style?: React.CSSProperties;
  };
  /** When true, header shows grab cursor. */
  draggable?: boolean;
}

function parseCorrectAnswers(raw?: string | null): string[] | undefined {
  if (raw == null || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // fall through to single value
    }
  }
  // If raw looks like JSON array but failed, or comma-separated fallback
  if (trimmed.includes(',')) {
    // do not split if it was intended single answer containing comma — prefer whole value as single answer
    // But if it failed JSON parse, treat as single answer
  }
  return [trimmed];
}

function serializeCorrectAnswers(answers?: string[] | null): string | null {
  if (!answers || answers.length === 0) return null;
  // Filter out empty strings only at serialization boundary? Keep placeholders as empty for editing, but persist filtered
  const filtered = answers.filter((a) => a != null);
  if (filtered.length === 0) return null;
  return JSON.stringify(filtered);
}

function toPdfFields(dtoFields: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseFieldDto[]): PdfExerciseField[] {
  return dtoFields.map((f) => ({
    id: f.id,
    name: f.name,
    type: (f.fieldType === 'CHECKBOX' ? 'CHECKBOX' : 'TEXT') as PdfExerciseField['type'],
    pageIndex: f.pageIndex,
    rect: { x: f.x, y: f.y, width: f.width, height: f.height },
    value: f.value ?? '',
    required: f.required,
    readOnly: f.readOnly,
    fontSize: f.fontSize ?? undefined,
    textColor: f.textColor ?? undefined,
    correctAnswers: parseCorrectAnswers(f.correctAnswers ?? null),
    caseSensitive: f.caseSensitive ?? false,
    exactMatch: f.exactMatch ?? false,
  }));
}

const STABLE_NOOP: (...args: unknown[]) => void = () => {};
const EMPTY_FILL_VALUES: import('../../../pdf-form/model/fillTypes').FillValuesMap = {};
const EMPTY_FIELDS: PdfExerciseField[] = [];
const EMPTY_PAGE_INDICES: number[] = [];

// Global cache — survives pin/unpin remounts so PDF is not re-fetched
const pdfCache = new Map<string, PDFDocumentProxy>();

function pdfCacheKey(exerciseId: number, documentId: string | number): string {
  return `${exerciseId}::${documentId}`;
}

export function getCachedPdf(exerciseId: number, documentId: string | number): PDFDocumentProxy | undefined {
  return pdfCache.get(pdfCacheKey(exerciseId, documentId));
}

export function InteractivePdfCard({
  block,
  exerciseId,
  points,
  collapsed,
  pinned,
  onToggleCollapsed,
  onTogglePinned,
  hidePin = false,
  onDelete,
  dragHandleProps,
  draggable = false,
}: InteractivePdfCardProps): ReactNode {
  const theme = useTheme();
  const [zoom, setZoom] = useState(1);
  const handleZoomIn = useCallback(() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10)), []);
  const handleZoomOut = useCallback(() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10)), []);
  const handleZoomReset = useCallback(() => setZoom(1), []);

  const { data: documents, isLoading: docsLoading, error: docsError } = usePdfExerciseDocuments(exerciseId ?? null);

  const document = useMemo(
    () => documents?.find((d) => d.questionId === block.data.questionId) ?? null,
    [documents, block.data.questionId],
  );

  const {
    data: arrayBuffer,
    isLoading: fileLoading,
    error: fileError,
    refetch: refetchFile,
    isFetching: fileFetching,
  } = useQuery({
    queryKey: ['pdf-file', exerciseId, document?.id],
    queryFn: () => pdfExerciseDocumentApi.downloadFile(exerciseId!, document!.id),
    enabled: !!exerciseId && !!document?.id,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(() => {
    if (exerciseId && document?.id) {
      const cached = getCachedPdf(exerciseId, document.id);
      if (cached) return cached;
    }
    return null;
  });
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  useEffect(() => {
    pdfRef.current = pdf;
  }, [pdf]);

  useEffect(() => {
    if (!arrayBuffer) {
      setPdf(null);
      setPdfError(null);
      setPdfLoading(false);
      return;
    }
    if (!document?.id || !exerciseId) return;
    const cacheKey = pdfCacheKey(exerciseId, document.id);
    const cached = pdfCache.get(cacheKey);
    if (cached) {
      setPdf(cached);
      setPdfError(null);
      setPdfLoading(false);
      return;
    }
    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjs.getDocument> | null = null;
    let activePdf: PDFDocumentProxy | null = null;

    const load = async () => {
      setPdfLoading(true);
      setPdfError(null);
      try {
        let rawBuffer: ArrayBuffer;
        const unknownBuf = arrayBuffer as unknown;
        if (unknownBuf instanceof ArrayBuffer) rawBuffer = unknownBuf;
        else if (unknownBuf instanceof Uint8Array) rawBuffer = (unknownBuf as Uint8Array).buffer as ArrayBuffer;
        else if (unknownBuf instanceof Blob) rawBuffer = await (unknownBuf as Blob).arrayBuffer();
        else if ((unknownBuf as { data?: unknown })?.data instanceof ArrayBuffer) rawBuffer = (unknownBuf as { data: ArrayBuffer }).data;
        else rawBuffer = arrayBuffer as unknown as ArrayBuffer;
        const sourceBytes = new Uint8Array(rawBuffer);
        if (sourceBytes.length < 5) throw new Error('PDF is too small');
        const header = String.fromCharCode(...sourceBytes.slice(0, 5));
        if (!header.startsWith('%PDF-')) throw new Error('Invalid PDF header');
        const pdfData = new Uint8Array(sourceBytes);
        loadingTask = pdfjs.getDocument({ data: pdfData });
        const loaded = await loadingTask.promise;
        if (cancelled) {
          try { (loaded as unknown as { destroy?: () => void }).destroy?.(); } catch { /* ignore */ }
          return;
        }
        activePdf = loaded;
        pdfCache.set(cacheKey, loaded);
        setPdf(loaded);
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Не удалось загрузить PDF');
          setPdf(null);
        }
      } finally {
        // Must always clear loading — cancelled remount must not leave spinner forever
        setPdfLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      if (loadingTask && !activePdf) {
        try { (loadingTask as unknown as { destroy?: () => Promise<void> }).destroy?.(); } catch { /* ignore */ }
      }
      if (activePdf) {
        // Keep cached instance alive across pin/unpin remounts — do not destroy if it's in cache
        if (pdfCache.get(cacheKey) === activePdf) return;
        const fullscreenPdf = usePdfFullscreenStore.getState().pdf;
        if (fullscreenPdf === activePdf) return;
        try { (activePdf as unknown as { destroy?: () => void }).destroy?.(); } catch { /* ignore */ }
      }
    };
  }, [arrayBuffer, document?.id, exerciseId]);

  const openFullscreen = usePdfFullscreenStore((s) => s.open);

  const baseFields = useMemo(() => (document ? toPdfFields(document.fields) : EMPTY_FIELDS), [document]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [localFields, setLocalFields] = useState<PdfExerciseField[]>(() => baseFields);
  const queryClient = useQueryClient();
  const [persistError, setPersistError] = useState<string | null>(null);

  // Sync local fields when document identity changes (switching question) — also clear selection
  useEffect(() => {
    setLocalFields(baseFields);
    setSelectedFieldId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

  // When baseFields content changes externally (e.g. initial load or after invalidation), sync if ids differ
  // Keep selection — do not clear on save-triggered refetch
  useEffect(() => {
    if (!document) return;
    if (localFields.length !== baseFields.length) {
      const localIds = new Set(localFields.map((f) => f.id));
      const baseIds = new Set(baseFields.map((f) => f.id));
      let sameIds = localIds.size === baseIds.size;
      if (sameIds) {
        for (const id of localIds) if (!baseIds.has(id)) { sameIds = false; break; }
      }
      if (!sameIds) setLocalFields(baseFields);
    } else if (localFields.length === 0 && baseFields.length > 0) {
      setLocalFields(baseFields);
    }
  }, [baseFields, document, localFields]);

  const fields = localFields;

  const persistTimeoutRef = useRef<number | null>(null);
  const schedulePersist = useCallback((nextFields: PdfExerciseField[]) => {
    if (!document?.id || !exerciseId) return;
    if (persistTimeoutRef.current) window.clearTimeout(persistTimeoutRef.current);
    persistTimeoutRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const fieldDtos = nextFields.map((f, idx) => ({
            id: f.id,
            pageIndex: f.pageIndex,
            sortOrder: idx,
            x: f.rect.x,
            y: f.rect.y,
            width: f.rect.width,
            height: f.rect.height,
            fieldType: f.type === 'CHECKBOX' ? 'CHECKBOX' : 'TEXT',
            name: f.name,
            required: f.required,
            readOnly: f.readOnly,
            value: f.value == null || f.value === '' ? null : String(f.value),
            fontSize: f.fontSize ?? 12,
            textColor: f.textColor ?? '#000000',
            correctAnswers: serializeCorrectAnswers(f.correctAnswers),
            caseSensitive: !!f.caseSensitive,
            exactMatch: !!f.exactMatch,
          }));
          await pdfExerciseDocumentApi.replaceFields(exerciseId, document.id, fieldDtos as unknown as import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseFieldDto[]);
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          if (document.id) queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
          setPersistError(null);
        } catch (err) {
          setPersistError(err instanceof Error ? err.message : 'Ошибка сохранения');
        }
      })();
    }, 450);
  }, [document?.id, exerciseId, queryClient]);

  useEffect(() => () => { if (persistTimeoutRef.current) window.clearTimeout(persistTimeoutRef.current); }, []);

  const handleSelectField = useCallback((fieldId: string | null) => {
    setSelectedFieldId(fieldId);
  }, []);

  const handleAnswersChange = useCallback((fieldId: string, answers: string[]) => {
    setLocalFields((prev) => {
      const next = prev.map((f) => (f.id === fieldId ? { ...f, correctAnswers: answers } : f));
      schedulePersist(next);
      return next;
    });
  }, [schedulePersist]);

  const handleSettingsChange = useCallback((fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => {
    setLocalFields((prev) => {
      const next = prev.map((f) => (f.id === fieldId ? { ...f, ...patch } : f));
      schedulePersist(next);
      return next;
    });
  }, [schedulePersist]);

  const handleDeleteFieldFromSidebar = useCallback((fieldId: string) => {
    setLocalFields((prev) => {
      const next = prev.filter((f) => f.id !== fieldId);
      schedulePersist(next);
      return next;
    });
    setSelectedFieldId(null);
  }, [schedulePersist]);

  const selectedField = useMemo(() => fields.find((f) => f.id === selectedFieldId) ?? null, [fields, selectedFieldId]);
  const selectedFieldIndex = useMemo(() => {
    if (!selectedFieldId) return -1;
    return fields.findIndex((f) => f.id === selectedFieldId);
  }, [fields, selectedFieldId]);

  const effectivePageIndices = useMemo(() => {
    if (!pdf || !document) return EMPTY_PAGE_INDICES;
    const src = document.sourcePageIndices;
    if (src && src.length > 0) return src;
    return Array.from({ length: pdf.numPages }, (_, i) => i);
  }, [pdf, document]);

  // Fill support for expanded mode — reuse existing engine
  const fill = usePdfFormFill({ fields });
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  useEffect(() => { setCurrentPageIndex(0); }, [document?.id]);
  const effectivePageCount = effectivePageIndices.length > 0 ? effectivePageIndices.length : (pdf?.numPages ?? 0);
  useEffect(() => {
    if (currentPageIndex >= effectivePageCount && effectivePageCount > 0) setCurrentPageIndex(effectivePageCount - 1);
  }, [effectivePageCount, currentPageIndex]);

  const handleFillValueChange = useCallback((fieldId: string, value: string | boolean) => {
    fill.setFieldValue(fieldId, value as unknown as import('../../../pdf-form/model/fillTypes').FieldValue);
  }, [fill]);

  // ── Render helpers that never unmount pdf (stable lifecycle) ──
  const renderBodyContent = (): ReactNode => {
    if (docsLoading) {
      return (
        <Box sx={{ p: 1.5 }}>
          <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1, mb: 1 }} />
          <Skeleton variant="text" width="60%" />
        </Box>
      );
    }
    if (docsError) {
      return (
        <Box sx={{ p: 1.5 }}>
          <Alert severity="error" sx={{ fontSize: '0.8rem' }}>Не удалось загрузить данные PDF-документа</Alert>
        </Box>
      );
    }
    if (!document) {
      return (
        <Box sx={{ p: 1.5, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>PDF-документ не найден</Typography>
          <Typography variant="caption" color="text.secondary">Вопрос существует, но связанный PDF-документ отсутствует</Typography>
        </Box>
      );
    }
    if (fileError || pdfError) {
      return (
        <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Alert severity="error" sx={{ fontSize: '0.8rem' }}>{pdfError ?? 'Не удалось загрузить PDF'}</Alert>
          <Button size="small" variant="outlined" onClick={() => void refetchFile()} sx={{ alignSelf: 'flex-start' }}>Повторить</Button>
        </Box>
      );
    }
    if (!pdf) {
      if (fileLoading || fileFetching || pdfLoading) {
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, p: 2 }}>
            <CircularProgress size={20} />
            <Typography variant="caption" color="text.secondary">Загрузка PDF...</Typography>
            <Skeleton variant="rectangular" height={160} width="100%" sx={{ borderRadius: 1 }} />
          </Box>
        );
      }
      return (
        <Box sx={{ p: 1.5, textAlign: 'center' }}>
          <Typography variant="caption" color="text.secondary">PDF не загружен</Typography>
        </Box>
      );
    }

    if (pinned) {
      // Expanded full PDF mode — uses existing PdfViewer + fill engine, same pdf instance
      const mode: EditorMode = 'FILL';
      const sourcePageIndices = document.sourcePageIndices ?? null;
      return (
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* zoom toolbar */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', flexShrink: 0 }}>
            <IconButton size="small" onClick={handleZoomOut} disabled={zoom <= 0.5} aria-label="Уменьшить"><ZoomOutIcon fontSize="small" /></IconButton>
            <Typography variant="caption" sx={{ minWidth: 42, textAlign: 'center', cursor: 'pointer', userSelect: 'none' }} onClick={handleZoomReset}>{Math.round(zoom * 100)}%</Typography>
            <IconButton size="small" onClick={handleZoomIn} disabled={zoom >= 2} aria-label="Увеличить"><ZoomInIcon fontSize="small" /></IconButton>
            <Box sx={{ flex: 1 }} />
            <Typography variant="caption" color="text.secondary">{effectivePageCount} стр. · {fields.length} полей</Typography>
            {selectedFieldId && (
              <Typography variant="caption" sx={{ ml: 1, px: 1, py: 0.25, bgcolor: 'primary.main', color: 'white', borderRadius: 1, fontSize: '0.7rem' }}>
                Поле #{selectedFieldIndex + 1} выбрано
              </Typography>
            )}
          </Box>
          {persistError && (
            <Alert severity="warning" sx={{ mx: 1, mt: 0.5, py: 0, fontSize: '0.75rem' }} onClose={() => setPersistError(null)}>
              {persistError}
            </Alert>
          )}
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', bgcolor: '#eef1f5', display: 'flex' }}>
            <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', display: 'flex' }}>
              <PdfViewer
                pdf={pdf}
                fields={fields}
                mode={mode}
                selectedFieldId={selectedFieldId}
                sourcePageIndices={sourcePageIndices}
                currentPageIndex={currentPageIndex}
                onPageChange={setCurrentPageIndex}
                onFieldSelect={handleSelectField}
                onFieldValueChange={STABLE_NOOP}
                onFieldAdd={STABLE_NOOP}
                onFieldDelete={STABLE_NOOP}
                onFieldMove={STABLE_NOOP}
                onFieldResize={STABLE_NOOP}
                onTabNavigation={STABLE_NOOP}
                fillValues={fill.values}
                fillActiveFieldId={fill.activeFieldId}
                onFillFieldValueChange={handleFillValueChange}
                onFillFieldFocus={fill.setActiveFieldId}
                onFillTabKey={fill.handleTabKey}
                onFillSetFieldRef={fill.setFieldRef}
                onFillClearActiveField={() => { fill.setActiveFieldId(null); }}
                zoom={zoom}
              />
            </Box>
            {selectedField && (
              <PdfFieldAnswersSidebar
                field={selectedField}
                fieldIndex={selectedFieldIndex}
                onClose={() => setSelectedFieldId(null)}
                onDeleteField={handleDeleteFieldFromSidebar}
                onAnswersChange={handleAnswersChange}
                onSettingsChange={handleSettingsChange}
              />
            )}
          </Box>
        </Box>
      );
    }

    // Compact preview — first page only (same pdf, no remount)
    const firstPageIndex = effectivePageIndices[0] ?? 0;
    const pageCount = effectivePageCount;
    const compactMode: EditorMode = 'VIEW';
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ bgcolor: '#f8fafc', p: 1.25, overflow: 'hidden', maxHeight: 380, display: 'flex', justifyContent: 'center', '& canvas': { maxWidth: '100%', height: 'auto' } }}>
          {effectivePageIndices.length === 0 ? (
            <Typography variant="caption" color="text.secondary" sx={{ py: 2 }}>Нет страниц для отображения</Typography>
          ) : (
            <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
              <PdfPage
                pdf={pdf}
                pageIndex={firstPageIndex}
                fields={fields}
                mode={compactMode}
                selectedFieldId={null}
                onFieldSelect={STABLE_NOOP}
                onFieldValueChange={STABLE_NOOP}
                onFieldAdd={STABLE_NOOP}
                onFieldDelete={STABLE_NOOP}
                onFieldMove={STABLE_NOOP}
                onFieldResize={STABLE_NOOP}
                onTabNavigation={STABLE_NOOP}
                fillValues={EMPTY_FILL_VALUES}
                fillActiveFieldId={null}
                onFillFieldValueChange={STABLE_NOOP}
                onFillFieldFocus={STABLE_NOOP}
                onFillTabKey={STABLE_NOOP}
                onFillSetFieldRef={STABLE_NOOP}
                onFillClearActiveField={STABLE_NOOP}
              />
            </Box>
          )}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, px: 1.75, py: 1.25, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
            {pageCount} {pageCount === 1 ? 'страница' : pageCount < 5 ? 'страницы' : 'страниц'} • {fields.length} {fields.length === 1 ? 'поле' : fields.length < 5 ? 'поля' : 'полей'}
          </Typography>
          <Button
            size="small"
            variant="contained"
            color="primary"
            onClick={() => { if (pdf && document && exerciseId) openFullscreen({ pdf, pdfDocument: document, exerciseId }); }}
            disabled={!pdf}
            aria-label="Открыть PDF"
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 1.5, px: 1.5 }}
          >
            Открыть PDF
          </Button>
        </Box>
      </Box>
    );
  };

  const headerCursor = draggable && !pinned ? 'grab' : 'default';
  const HEADER_HEIGHT = 56;

  return (
    <Box
      data-interactive-pdf-card={block.id}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 1.5,
        border: '1px solid',
        borderColor: pinned ? theme.palette.primary.main : '#e2e8f0',
        bgcolor: theme.palette.background.paper,
        overflow: 'hidden',
        boxShadow: pinned ? '0 4px 12px rgba(15,23,42,0.12)' : '0 1px 2px rgba(15,23,42,0.04)',
        pointerEvents: 'auto',
        transition: 'border-color 120ms ease, box-shadow 120ms ease',
        '&:hover': { borderColor: pinned ? theme.palette.primary.main : '#cbd5e1' },
        ...(pinned
          ? collapsed
            ? { width: '100%', height: HEADER_HEIGHT, minHeight: HEADER_HEIGHT, maxHeight: HEADER_HEIGHT, maxWidth: 'none' }
            : {
                width: '100%',
                height: 'calc(100vh - 124px)',
                minHeight: 480,
                maxHeight: 'calc(100vh - 124px)',
                maxWidth: 'none',
              }
          : collapsed
            ? { minWidth: 260, maxWidth: 420, height: HEADER_HEIGHT, minHeight: HEADER_HEIGHT, maxHeight: HEADER_HEIGHT }
            : { minWidth: 260, maxWidth: 420 }),
      }}
    >
      <Box
        onPointerDown={dragHandleProps?.onPointerDown}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          px: 1.75,
          py: 1.25,
          minHeight: 56,
          cursor: headerCursor,
          userSelect: 'none',
          flexShrink: 0,
          borderBottom: pinned ? '1px solid' : 'none',
          borderColor: 'divider',
          bgcolor: pinned ? alpha(theme.palette.primary.main, 0.02) : 'transparent',
          ...(dragHandleProps?.style ?? {}),
          '&:active': draggable && !pinned ? { cursor: 'grabbing' } : {},
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 1, bgcolor: alpha(theme.palette.primary.main, 0.1), color: theme.palette.primary.main, flexShrink: 0 }}>
          <QuestionIcon fontSize="small" />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, color: theme.palette.text.primary, lineHeight: 1.3, fontSize: '0.9rem' }}>
            Интерактивный PDF
          </Typography>
          <Typography variant="caption" sx={{ color: theme.palette.text.secondary, lineHeight: 1.2 }}>
            Упражнение · {points != null && points > 0 ? `${points} баллов` : 'без баллов'}
          </Typography>
        </Box>
        {!hidePin && (
          <IconButton
            size="small"
            className="nodrag nopan"
            aria-label={pinned ? 'Открепить PDF' : 'Закрепить PDF сверху'}
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onTogglePinned();
            }}
            sx={{
              flexShrink: 0, width: 30, height: 30, borderRadius: 1, border: '1px solid',
              borderColor: pinned ? theme.palette.primary.main : 'divider',
              bgcolor: pinned ? alpha(theme.palette.primary.main, 0.08) : 'background.paper',
              color: pinned ? theme.palette.primary.main : 'text.secondary',
              pointerEvents: 'auto',
              '&:hover': { bgcolor: pinned ? alpha(theme.palette.primary.main, 0.12) : 'action.hover', borderColor: pinned ? theme.palette.primary.main : '#cbd5e1', color: pinned ? theme.palette.primary.main : 'text.primary' },
            }}
          >
            {pinned ? <PushPinIcon fontSize="small" /> : <PushPinOutlinedIcon fontSize="small" />}
          </IconButton>
        )}
        <IconButton
          size="small"
          className="nodrag nopan"
          aria-label={collapsed ? 'Развернуть PDF' : 'Свернуть PDF'}
          onPointerDownCapture={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => { event.stopPropagation(); event.preventDefault(); onToggleCollapsed(); }}
          sx={{
            flexShrink: 0, width: 30, height: 30, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', color: 'text.secondary', pointerEvents: 'auto',
            '&:hover': { bgcolor: 'action.hover', borderColor: '#cbd5e1', color: 'text.primary' },
          }}
        >
          {collapsed ? <ExpandMoreIcon fontSize="small" /> : <ExpandLessIcon fontSize="small" />}
        </IconButton>
        {onDelete && (
          <IconButton
            size="small"
            className="nodrag nopan"
            aria-label="Удалить блок"
            title="Удалить блок"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            sx={{
              flexShrink: 0,
              width: 30,
              height: 30,
              borderRadius: 1,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              color: 'text.secondary',
              pointerEvents: 'auto',
              '&:hover': {
                bgcolor: 'error.lighter',
                borderColor: 'error.light',
                color: 'error.main',
              },
            }}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
      <Box
        sx={{
          display: collapsed ? 'none' : 'flex',
          flexDirection: 'column',
          flex: pinned ? 1 : '0 1 auto',
          minHeight: 0,
          overflow: pinned ? 'hidden' : 'visible',
          borderTop: pinned ? 'none' : '1px solid',
          borderColor: 'divider',
        }}
      >
        {/* Stable PDF subtree — never unmounted on collapse, only visually hidden */}
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: pinned ? 1 : '0 1 auto', minHeight: 0, overflow: pinned ? 'hidden' : 'visible', pointerEvents: 'auto' }}>
          {renderBodyContent()}
        </Box>
      </Box>
    </Box>
  );
}

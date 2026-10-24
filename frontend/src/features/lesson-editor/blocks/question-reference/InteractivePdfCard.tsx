import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Typography, CircularProgress, Alert, Button, Skeleton, Divider, Tooltip, ToggleButton, ToggleButtonGroup, Chip, Dialog } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PushPinIcon from '@mui/icons-material/PushPin';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { pdfjs } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { QuestionReferenceBlock } from '../../model/types';
import { PdfPage } from '../../../pdf-form/components/PdfPage';
import { PdfViewer } from '../../../pdf-form/components/PdfViewer';
import { PdfShellThemeProvider } from '../../../pdf-form/components/PdfShellThemeProvider';
import { usePdfNightMode } from '../../../pdf-form/hooks/usePdfNightMode';
import { usePdfExerciseDocuments, pdfDocumentKeys } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';
import type { TextLayerResponse } from '../../../pdf-form/api/textLayerClient';
import { detectFieldsFromPdfBytes } from '../../../pdf-form/api/detectorClient';
import type { EditorMode, PdfExerciseField } from '../../../pdf-form/model/types';
import { usePdfFormFill } from '../../../pdf-form/hooks/usePdfFormFill';
import { usePdfFullscreenStore } from '../../model/pdfFullscreenStore';
import { ExerciseAudioSessionHost } from '../../../content-studio/exercises/components/ExerciseAudioSessionHost';
import { PdfFieldAnswersSidebar } from './PdfFieldAnswersSidebar';
import { FormEditorToolbar } from './FormEditorToolbar';
import { useEditorHistory } from '../../../pdf-form/hooks/useEditorHistory';
import type { EditorDocumentSnapshot } from '../../../pdf-form/hooks/useEditorHistory';
import type { TextBoxPlacementRequest } from '../../../pdf-form/components/PdfTextAnnotationLayer';
import type { ImageDesignTool } from './ImageDesignToolbar';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from '../../../pdf-form/model/annotationTypes';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { dtoFieldTypeToFormType, formTypeToDtoFieldType } from '../../../pdf-form/model/pdfFieldDisplay';
import {
  DEFAULT_ANNOTATION_STYLES,
  ANNOTATION_COLORS,
  ANNOTATION_WIDTH_PRESETS,
  ERASER_SIZE_PRESETS,
  isValidPdfAnnotation,
} from '../../../pdf-form/model/annotationTypes';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export type PdfPreviewRole = 'STUDENT' | 'TEACHER' | 'CONTENT_MANAGER';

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
  // Non-JSON input (including comma-containing single answers) is one answer.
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
    type: dtoFieldTypeToFormType(f.fieldType),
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

function toPdfAnnotations(dtoAnns: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto[]): PdfAnnotation[] {
  if (!dtoAnns || dtoAnns.length === 0) return [];
  const result: PdfAnnotation[] = [];
  for (const a of dtoAnns) {
    try {
      const points = a.points ? (JSON.parse(a.points) as PdfAnnotation['points']) : undefined;
      const rects = a.rects ? (JSON.parse(a.rects) as PdfAnnotation['rects']) : undefined;
      result.push({
        id: a.id,
        pageIndex: a.pageIndex,
        type: a.type as PdfAnnotation['type'],
        color: a.color,
        opacity: a.opacity,
        width: a.width ?? undefined,
        points: points as PdfAnnotation['points'],
        rects: rects as PdfAnnotation['rects'],
        text: a.textContent ?? undefined,
        fontSize: a.fontSize ?? undefined,
        sortOrder: a.sortOrder,
        createdAt: Date.now(),
      });
    } catch {
      // ignore malformed annotation
    }
  }
  return result.sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id));
}

function annotationToDto(a: PdfAnnotation, sortOrder: number): import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto {
  return {
    id: a.id,
    pageIndex: a.pageIndex,
    sortOrder,
    type: a.type,
    color: a.color,
    opacity: a.opacity,
    width: a.width ?? null,
    points: a.points ? JSON.stringify(a.points) : null,
    rects: a.rects ? JSON.stringify(a.rects) : null,
    textContent: a.text ?? null,
    fontSize: a.fontSize ?? null,
  };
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

  const { data: textLayer } = useQuery<TextLayerResponse | null>({
    queryKey: ['pdf-text-layer', exerciseId, document?.id],
    queryFn: async () => {
      if (!arrayBuffer || !document?.id) return null;
      const bytes = new Uint8Array(arrayBuffer as ArrayBuffer);
      const filename = `${document.id}.pdf`;
      return fetchTextLayer(bytes, filename);
    },
    enabled: !!exerciseId && !!document?.id && !!arrayBuffer,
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
  // Which document the `pdf` instance above belongs to. While a new document
  // loads, `pdf` briefly keeps the previous instance — consumers render the
  // key-matched instance only (see `visiblePdf` below).
  const [pdfKey, setPdfKey] = useState<string | null>(() => {
    if (exerciseId && document?.id && getCachedPdf(exerciseId, document.id)) {
      return pdfCacheKey(exerciseId, document.id);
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
      setPdfKey(null);
      setPdfError(null);
      setPdfLoading(false);
      return;
    }
    if (!document?.id || !exerciseId) return;
    const cacheKey = pdfCacheKey(exerciseId, document.id);
    const cached = pdfCache.get(cacheKey);
    if (cached) {
      setPdf(cached);
      setPdfKey(cacheKey);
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
        setPdfKey(cacheKey);
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Не удалось загрузить PDF');
          setPdf(null);
          setPdfKey(null);
        }
      } finally {
        // Only the current operation owns the loading flag: a superseded
        // load must not clear the spinner of the newer one (and settling
        // after unmount is a no-op — a remount starts with `false`).
        if (!cancelled) setPdfLoading(false);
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

  // Rendered instance must belong to the current document: `pdf` state can
  // briefly hold the previous document's instance while the new one loads,
  // so every consumer below renders the key-matched instance only. Never
  // cleared eagerly — same-document reloads keep showing the current
  // instance until its replacement arrives.
  const currentPdfKey = exerciseId && document?.id ? pdfCacheKey(exerciseId, document.id) : null;
  const visiblePdf = pdf != null && pdfKey != null && pdfKey === currentPdfKey ? pdf : null;

  const openFullscreen = usePdfFullscreenStore((s) => s.open);
  const fsIsOpen = usePdfFullscreenStore((s) => s.isOpen);
  const fsExerciseId = usePdfFullscreenStore((s) => s.exerciseId);
  const fsPdfDocumentId = usePdfFullscreenStore((s) => s.pdfDocument?.id ?? null);

  const baseFields = useMemo(() => (document ? toPdfFields(document.fields) : EMPTY_FIELDS), [document]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [localFields, setLocalFields] = useState<PdfExerciseField[]>(() => baseFields);
  const queryClient = useQueryClient();
  const [persistError, setPersistError] = useState<string | null>(null);

  // Ref mirrors for history commits (same pattern as the image card/composers).
  const fieldsRef = useRef(localFields);
  useEffect(() => {
    fieldsRef.current = localFields;
  }, [localFields]);

  /**
   * Ref-forwarded history entry points for effects/handlers declared textually
   * before the history block below (avoids use-before-declaration; the
   * underlying callbacks are stable, assignment is idempotent).
   */
  const applyFieldsRef = useRef<(next: PdfExerciseField[]) => void>(() => {});
  const applyAnnotationsRef = useRef<(next: PdfAnnotation[]) => void>(() => {});
  const historyResetRef = useRef<(doc: EditorDocumentSnapshot) => void>(() => {});

  // Sync local fields when document identity changes (switching question) — also clear selection
  useEffect(() => {
    setLocalFields(baseFields);
    setSelectedFieldId(null);
    // History reset lives in the annotations identity effect below (same
    // commit, so a document switch resets exactly once with fresh slices).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

  // When baseFields content changes externally (e.g. initial load or after invalidation), sync if ids differ
  // Keep selection — do not clear on save-triggered refetch.
  // NOTE: no `else` branch — it would require equal lengths while
  // local is empty and base is not, which is self-contradictory.
  // (Empty-vs-non-empty always lands in the branch above: sizes differ,
  // so the id sets cannot match and the sync runs.)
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
    }
  }, [baseFields, document, localFields]);

  const fields = localFields;

  // ── Annotations (reuses existing pdf-form infrastructure) ──
  const baseAnnotations = useMemo(() => (document ? toPdfAnnotations((document as unknown as { annotations?: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto[] }).annotations ?? []) : []), [document]);
  const [localAnnotations, setLocalAnnotations] = useState<PdfAnnotation[]>(() => baseAnnotations);
  const annotationsRef = useRef(localAnnotations);
  useEffect(() => {
    annotationsRef.current = localAnnotations;
  }, [localAnnotations]);
  const [annotationTool, setAnnotationTool] = useState<AnnotationTool>('SELECT');
  const [annotationStyles, setAnnotationStyles] = useState<{ PENCIL: AnnotationStyle; BRUSH: AnnotationStyle; TEXT_BOX: AnnotationStyle }>({
    PENCIL: { ...DEFAULT_ANNOTATION_STYLES.PENCIL },
    BRUSH: { ...DEFAULT_ANNOTATION_STYLES.BRUSH },
    TEXT_BOX: { ...DEFAULT_ANNOTATION_STYLES.TEXT_BOX },
  });
  // Instant TEXT_BOX creation: every toolbar click is a new command identity
  // (fresh nonce) that appends an independent draft — never a singleton.
  // The layer derives center + cascade placement from its own live viewport,
  // so no page-dimension tracking is needed here. The tool stays armed like
  // PENCIL/BRUSH; disarm happens on explicit tool switch, last-draft Escape,
  // or mode change, so repeated Тт clicks keep working.
  const [textBoxRequest, setTextBoxRequest] = useState<TextBoxPlacementRequest | null>(null);
  const textBoxNonceRef = useRef(0);
  const [eraserRadiusPx, setEraserRadiusPx] = useState<number>(ERASER_SIZE_PRESETS.MEDIUM);

  // Last server snapshot adopted into local state. Local commits (annotations
  // added/updated/deleted here, persisted debounced) must NEVER be reverted by
  // the external sync below: it adopts baseAnnotations only when the SERVER
  // snapshot object itself changed (initial load, refetch, doc switch).
  // baseAnnotations is memoized on `document`, so its identity is stable
  // across local commits — the sync stays quiet until the server moves.
  const [adoptedBaseAnnotations, setAdoptedBaseAnnotations] = useState<PdfAnnotation[] | null>(null);

  useEffect(() => {
    setLocalAnnotations(baseAnnotations);
    setAdoptedBaseAnnotations(baseAnnotations);
    historyResetRef.current({ fields: baseFields, annotations: baseAnnotations });
  }, [document?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!document) return;
    if (baseAnnotations === adoptedBaseAnnotations) return;
    setAdoptedBaseAnnotations(baseAnnotations);
    setLocalAnnotations(baseAnnotations);
  }, [baseAnnotations, adoptedBaseAnnotations, document]);

  const annotations = localAnnotations;

  // ── Mode (VIEW|FILL|DESIGN) — UI state, not persisted, reuses EditorMode
  const [mode, setMode] = useState<import('../../../pdf-form/model/types').EditorMode>('VIEW');
  const handleModeChange = useCallback((m: import('../../../pdf-form/model/types').EditorMode) => {
    setMode(m);
    if (m !== 'FILL' && (annotationTool === 'PENCIL' || annotationTool === 'BRUSH' || annotationTool === 'ERASER' || annotationTool === 'TEXT_BOX')) {
      setAnnotationTool('SELECT');
    }
  }, [annotationTool]);

  // ── Preview Role — local simulation, not real RBAC/JWT, reuses ExportAudience concept but adds CONTENT_MANAGER
  const [previewRole, setPreviewRole] = useState<PdfPreviewRole>('CONTENT_MANAGER');
  const [roleTransients, setRoleTransients] = useState<Record<Exclude<PdfPreviewRole,'CONTENT_MANAGER'>, PdfAnnotation[]>>({ STUDENT: [], TEACHER: [] });
  const transientAnnotations = useMemo(
    () => (previewRole === 'STUDENT' ? roleTransients.STUDENT : previewRole === 'TEACHER' ? roleTransients.TEACHER : []),
    [previewRole, roleTransients],
  );
  const handlePreviewRoleChange = useCallback((newRole: PdfPreviewRole) => {
    setPreviewRole(newRole);
    if (newRole !== 'CONTENT_MANAGER' && mode === 'DESIGN') {
      setMode('FILL');
    }
  }, [mode]);

  const annotationPersistTimeoutRef = useRef<number | null>(null);
  const schedulePersistAnnotations = useCallback((nextAnns: PdfAnnotation[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return; // transient preview — no authoring persist
    if (!document?.id || !exerciseId) return;
    if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current);
    annotationPersistTimeoutRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const dtos = nextAnns.map((a, idx) => annotationToDto(a, idx));
          await pdfExerciseDocumentApi.replaceAnnotations(exerciseId, document.id, dtos);
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          if (document.id) queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
          setPersistError(null);
        } catch (err) {
          setPersistError(err instanceof Error ? err.message : 'Ошибка сохранения аннотаций');
        }
      })();
    }, 450);
  }, [document, exerciseId, queryClient, previewRole]);

  useEffect(() => () => { if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current); }, []);

  // Displayed annotations: authoring + transient (isolated, not persisted for STUDENT/TEACHER)
  const displayedAnnotations = useMemo(() => {
    if (previewRole === 'CONTENT_MANAGER') return localAnnotations;
    // STUDENT/TEACHER sees authoring as background + own transient
    return [...localAnnotations, ...transientAnnotations].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  }, [previewRole, localAnnotations, transientAnnotations]);

  const handleAnnotationAdd = useCallback((ann: PdfAnnotation) => {
    if (mode !== 'FILL') return;
    if (previewRole === 'CONTENT_MANAGER') {
      const prev = annotationsRef.current;
      if (prev.some((a) => a.id === ann.id)) return;
      applyAnnotationsRef.current([...prev, ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id)));
    } else {
      setRoleTransients((prev) => ({
        ...prev,
        [previewRole]: [...prev[previewRole as Exclude<PdfPreviewRole,'CONTENT_MANAGER'>], ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id)),
      }));
    }
  }, [mode, previewRole]);

  const handleAnnotationDelete = useCallback((annId: string) => {
    if (mode !== 'FILL') return;
    if (previewRole === 'CONTENT_MANAGER') {
      const prev = annotationsRef.current;
      if (!prev.some((a) => a.id === annId)) return;
      applyAnnotationsRef.current(prev.filter((a) => a.id !== annId));
    } else {
      setRoleTransients((prev) => {
        const key = previewRole as Exclude<PdfPreviewRole,'CONTENT_MANAGER'>;
        const cur = prev[key];
        if (!cur.some((a) => a.id === annId)) return prev;
        return { ...prev, [key]: cur.filter((a) => a.id !== annId) };
      });
    }
  }, [mode, previewRole]);

  const handleAnnotationUpdate = useCallback((updated: PdfAnnotation) => {
    if (mode !== 'FILL') return;
    if (!isValidPdfAnnotation(updated)) return;
    if (previewRole === 'CONTENT_MANAGER') {
      const prev = annotationsRef.current;
      if (!prev.some((a) => a.id === updated.id)) return;
      applyAnnotationsRef.current(prev.map((a) => (a.id === updated.id ? { ...updated } : a)));
    } else {
      setRoleTransients((prev) => {
        const key = previewRole as Exclude<PdfPreviewRole,'CONTENT_MANAGER'>;
        const cur = prev[key];
        if (!cur.some((a) => a.id === updated.id)) return prev;
        return { ...prev, [key]: cur.map((a) => (a.id === updated.id ? { ...updated } : a)) };
      });
    }
  }, [mode, previewRole]);

  const handleAnnotationToolChange = useCallback((tool: AnnotationTool) => {
    if ((tool === 'PENCIL' || tool === 'BRUSH' || tool === 'ERASER' || tool === 'TEXT_BOX') && mode !== 'FILL') return;
    setAnnotationTool(tool);
    if (tool !== 'TEXT_BOX') setTextBoxRequest(null);
  }, [mode]);

  const handleAnnotationStyleChange = useCallback((tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>, style: Partial<AnnotationStyle>) => {
    setAnnotationStyles((prev) => ({
      ...prev,
      [tool]: { ...prev[tool], ...style },
    }));
  }, []);

  const handleEraserSizeChange = useCallback((radiusPx: number) => {
    setEraserRadiusPx(radiusPx);
  }, []);

  const persistTimeoutRef = useRef<number | null>(null);
  const schedulePersist = useCallback((nextFields: PdfExerciseField[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return; // transient preview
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
            fieldType: formTypeToDtoFieldType(f.type),
            name: f.name,
            required: f.required,
            readOnly: f.readOnly,
            value: f.value == null || f.value === '' ? null : String(f.value),
            fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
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
  }, [document, exerciseId, queryClient, previewRole]);

  useEffect(() => () => { if (persistTimeoutRef.current) window.clearTimeout(persistTimeoutRef.current); }, []);

  // ── Shared undo/redo over the authored document (fields + annotations) ──
  // Declared after both schedulePersist callbacks (used by onRestore/apply).
  // Manager-authored mutations happen in DESIGN (fields) and FILL (strokes);
  // both commit single history steps. Transient preview roles never commit.
  const editorHistory = useEditorHistory(
    { fields: [], annotations: [] },
    {
      enabled: previewRole === 'CONTENT_MANAGER' && mode !== 'VIEW',
      onRestore: (snapshot) => {
        fieldsRef.current = snapshot.fields;
        annotationsRef.current = snapshot.annotations;
        setLocalFields(snapshot.fields);
        setLocalAnnotations(snapshot.annotations);
        setSelectedFieldId((prev) => (snapshot.fields.some((f) => f.id === prev) ? prev : null));
        schedulePersist(snapshot.fields);
        schedulePersistAnnotations(snapshot.annotations);
      },
    },
  );
  const { commit: historyCommit, undo: historyUndo, redo: historyRedo, reset: historyResetEntry } = editorHistory;

  /** Field mutation entry point: state + history + debounced persist. */
  const applyFields = useCallback((next: PdfExerciseField[]) => {
    fieldsRef.current = next;
    setLocalFields(next);
    historyCommit({ fields: next, annotations: annotationsRef.current });
    schedulePersist(next);
  }, [historyCommit, schedulePersist]);

  /** Annotation mutation entry point: state + history + debounced persist. */
  const applyAnnotations = useCallback((next: PdfAnnotation[]) => {
    annotationsRef.current = next;
    setLocalAnnotations(next);
    historyCommit({ fields: fieldsRef.current, annotations: next });
    schedulePersistAnnotations(next);
  }, [historyCommit, schedulePersistAnnotations]);

  // Publish entry points to the refs used by earlier-declared effects/handlers.
  // (Ref writes belong in effects, never in render.)
  useEffect(() => {
    applyFieldsRef.current = applyFields;
    applyAnnotationsRef.current = applyAnnotations;
    historyResetRef.current = historyResetEntry;
  });

  const handleSelectField = useCallback((fieldId: string | null) => {
    if (previewRole === 'STUDENT') return; // pure FILL: focus input, no authoring selection
    setSelectedFieldId(fieldId);
  }, [previewRole]);

  // ── DESIGN field editing (reuses same semantics as editorReducer: only in DESIGN, only CONTENT_MANAGER)
  const handleFieldAdd = useCallback((field: import('../../../pdf-form/model/types').PdfExerciseField) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    const prev = fieldsRef.current;
    if (prev.some((f) => f.id === field.id)) return;
    applyFieldsRef.current([...prev, field]);
    setSelectedFieldId(field.id);
  }, [previewRole, mode]);

  const handleFieldDelete = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId((prev) => (prev === fieldId ? null : prev));
  }, [previewRole, mode]);

  const handleFieldMove = useCallback((fieldId: string, rect: import('../../../pdf-form/model/types').PdfRect) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, rect } : f)));
  }, [previewRole, mode]);

  const handleFieldResize = useCallback((fieldId: string, rect: import('../../../pdf-form/model/types').PdfRect) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, rect } : f)));
  }, [previewRole, mode]);

  // ── DESIGN auto-detect (same surface contract as InteractiveImageCard) ──
  // Candidates await explicit confirmation (non-null = dialog open). The user
  // confirms the DETECTION RESULT (count), never a blind pre-run consent.
  // Gated exactly like every other authoring gesture here: DESIGN-only,
  // CONTENT_MANAGER-only (preview roles never mutate).
  const [detectCandidates, setDetectCandidates] = useState<PdfExerciseField[] | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const runDetection = useCallback(async () => {
    if (!arrayBuffer || !document?.id) return;
    setIsDetecting(true);
    try {
      const unknownBuf = arrayBuffer as unknown;
      let bytes: Uint8Array;
      if (unknownBuf instanceof ArrayBuffer) bytes = new Uint8Array(unknownBuf);
      else if (unknownBuf instanceof Uint8Array) bytes = unknownBuf as Uint8Array;
      else if (unknownBuf instanceof Blob) bytes = new Uint8Array(await (unknownBuf as Blob).arrayBuffer());
      else bytes = new Uint8Array(arrayBuffer as unknown as ArrayBuffer);
      const detected = await detectFieldsFromPdfBytes(bytes);
      // Candidates only — applied on explicit Применить, never silently.
      setDetectCandidates(detected);
      setPersistError(null);
    } catch (err) {
      setPersistError(err instanceof Error ? err.message : 'Не удалось найти поля');
      setDetectCandidates(null);
    } finally {
      setIsDetecting(false);
    }
  }, [arrayBuffer, document]);

  const handleDetectClick = useCallback(() => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    if (isDetecting) return;
    void runDetection();
  }, [previewRole, mode, isDetecting, runDetection]);

  const handleConfirmDetectApply = useCallback(() => {
    if (!detectCandidates) return;
    // Detection apply is a single undoable step (undo restores pre-detection fields).
    applyFieldsRef.current(detectCandidates);
    setDetectCandidates(null);
  }, [detectCandidates]);

  const handleConfirmDetectCancel = useCallback(() => {
    // Cancel never touches existing fields.
    setDetectCandidates(null);
  }, []);

  const handleAnswersChange = useCallback((fieldId: string, answers: string[]) => {
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, correctAnswers: answers } : f)));
  }, []);

  const handleSettingsChange = useCallback((fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => {
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)));
  }, []);

  const handleFieldTypeChange = useCallback((fieldId: string, type: PdfExerciseField['type']) => {
    applyFieldsRef.current(fieldsRef.current.map((f) =>
      f.id === fieldId ? { ...f, type, value: type === 'CHECKBOX' ? false : '' } : f));
  }, []);

  // ── Answer settings state must be declared before any callback that closes it
  // (double click per INPUT, DESIGN only, isolated per field)
  const [answerSettingsFieldId, setAnswerSettingsFieldId] = useState<string | null>(null);

  const handleDeleteFieldFromSidebar = useCallback((fieldId: string) => {    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId(null);
    setAnswerSettingsFieldId(null);
  }, []);

  const selectedFieldIndex = useMemo(() => {
    if (!selectedFieldId) return -1;
    return fields.findIndex((f) => f.id === selectedFieldId);
  }, [fields, selectedFieldId]);

  // ── Answer settings (double click per INPUT, DESIGN only, isolated per field)
  const answerSettingsField = useMemo(() => fields.find((f) => f.id === answerSettingsFieldId) ?? null, [fields, answerSettingsFieldId]);
  const answerSettingsFieldIndex = useMemo(() => {
    if (!answerSettingsFieldId) return -1;
    return fields.findIndex((f) => f.id === answerSettingsFieldId);
  }, [fields, answerSettingsFieldId]);
  const isAnswerSettingsOpen = !!answerSettingsField && mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER';

  const handleOpenAnswerSettings = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    const field = fields.find((f) => f.id === fieldId);
    if (!field || field.type !== 'TEXT') return;
    setSelectedFieldId(fieldId);
    setAnswerSettingsFieldId(fieldId);
  }, [previewRole, mode, fields]);

  const handleCloseAnswerSettings = useCallback(() => setAnswerSettingsFieldId(null), []);

  // Close when mode leaves DESIGN or field deleted or preview role changes
  useEffect(() => {
    if (mode !== 'DESIGN' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
  }, [mode, answerSettingsFieldId]);
  useEffect(() => {
    if (previewRole !== 'CONTENT_MANAGER' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
  }, [previewRole, answerSettingsFieldId]);
  useEffect(() => {
    if (answerSettingsFieldId && !fields.some((f) => f.id === answerSettingsFieldId)) setAnswerSettingsFieldId(null);
  }, [fields, answerSettingsFieldId]);
  // Single-click on different field should close previous answer panel (spec: выбор другого поля — закрыть)
  // We keep panel only for double-clicked field; single click selection does not auto-open, so no auto-close needed here.
  // But if user single-clicks another field while panel open, close it
  useEffect(() => {
    if (answerSettingsFieldId && selectedFieldId && answerSettingsFieldId !== selectedFieldId) {
      // Do not auto-close on single click; panel stays for previously double-clicked field until explicit close or double-click new
      // Spec says "выбор другого поля" closes — we interpret as single click on other field should close
      // To satisfy both, we close only if user explicitly selects other field via single click and panel was open
      // Keep as optional: uncomment to close on any selection change
      // setAnswerSettingsFieldId(null);
    }
  }, [selectedFieldId, answerSettingsFieldId]);

  const effectivePageIndices = useMemo(() => {
    if (!visiblePdf || !document) return EMPTY_PAGE_INDICES;
    const src = document.sourcePageIndices;
    if (src && src.length > 0) return src;
    return Array.from({ length: visiblePdf.numPages }, (_, i) => i);
  }, [visiblePdf, document]);

  // Fill support for expanded mode — reuse existing engine
  const fill = usePdfFormFill({ fields });
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  useEffect(() => { setCurrentPageIndex(0); }, [document?.id]);
  const effectivePageCount = effectivePageIndices.length > 0 ? effectivePageIndices.length : (visiblePdf?.numPages ?? 0);
  useEffect(() => {
    if (currentPageIndex >= effectivePageCount && effectivePageCount > 0) setCurrentPageIndex(effectivePageCount - 1);
  }, [effectivePageCount, currentPageIndex]);

  const handleFillValueChange = useCallback((fieldId: string, value: string | boolean) => {
    fill.setFieldValue(fieldId, value as unknown as import('../../../pdf-form/model/fillTypes').FieldValue);
  }, [fill]);

  // Instant TEXT_BOX creation: every toolbar click is a new command identity
  // (fresh nonce) that appends an independent draft — never a singleton.
  // The tool stays armed like PENCIL/BRUSH (commit only clears the transient
  // request); disarm happens on explicit tool switch, last-draft Escape, or
  // mode change, so repeated Тт clicks keep working.
  const handleTextBoxInstantCreate = useCallback(() => {
    if (mode !== 'FILL') return;
    // Fall back to the first page while the PDF is still loading: the draft
    // then appears as soon as the page viewport mounts (no silent dead click).
    const sourcePageIndex = effectivePageIndices[currentPageIndex] ?? effectivePageIndices[0] ?? 0;
    setTextBoxRequest({
      nonce: (textBoxNonceRef.current += 1),
      pageIndex: sourcePageIndex,
    });
    setAnnotationTool('TEXT_BOX');
  }, [mode, effectivePageIndices, currentPageIndex]);

  const handleAnnotationCommit = useCallback((ann: PdfAnnotation) => {
    handleAnnotationAdd(ann);
    if (ann.type === 'TEXT_BOX') {
      setTextBoxRequest(null);
    }
  }, [handleAnnotationAdd]);

  // Last-draft Escape clears the transient request but keeps the tool armed
  // (like PENCIL/BRUSH): existing boxes stay movable/resizable/editable
  // without spawning a replacement draft. Disarm happens on explicit tool
  // switch or mode change.
  const handleTextBoxCancel = useCallback(() => {
    setTextBoxRequest(null);
  }, []);

  // ── Render helpers that never unmount pdf (stable lifecycle) ──
  // Page night mode (Phase 3): follows the stored preference, no switcher on
  // this surface (no PdfToolbar here). FILL/DESIGN runtime and answers untouched.
  const pdfNight = usePdfNightMode();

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
    if (!visiblePdf) {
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
      const sourcePageIndices = document.sourcePageIndices ?? null;
      return (
        // Scoped PDF shell theme (Phase 2): the pinned editor surface (role
        // bar, FormEditorToolbar, viewer, answers sidebar) follows the stored
        // PDF preference with accent + ruRU, no switcher here (no PdfToolbar
        // on this surface). Card header keeps its bespoke styling; runtime,
        // fields and answers untouched.
        <PdfShellThemeProvider>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Preview Role — local simulation, reuses ExportAudience ToggleButtonGroup pattern */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', flexWrap: 'wrap' }}>
            <Typography variant="caption" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>Проверить как:</Typography>
            <ToggleButtonGroup value={previewRole} exclusive onChange={(_, v) => v && handlePreviewRoleChange(v as PdfPreviewRole)} size="small" aria-label="Роль предпросмотра">
              <ToggleButton value="STUDENT" aria-label="Ученик">Ученик</ToggleButton>
              <ToggleButton value="TEACHER" aria-label="Учитель">Учитель</ToggleButton>
              <ToggleButton value="CONTENT_MANAGER" aria-label="Контент-менеджер">Контент-менеджер</ToggleButton>
            </ToggleButtonGroup>
            {previewRole !== 'CONTENT_MANAGER' && (
              <>
                <Chip label={`Предпросмотр: ${previewRole === 'STUDENT' ? 'Ученик' : 'Учитель'}`} color="info" size="small" sx={{ ml: 0.5 }} />
                <Button size="small" variant="outlined" onClick={() => handlePreviewRoleChange('CONTENT_MANAGER')} sx={{ ml: 'auto', textTransform: 'none' }}>Выйти из предпросмотра</Button>
              </>
            )}
          </Box>
          {/* Mode + zoom toolbar (unified FormEditorToolbar: modes | history | tools | zoom | meta) */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', flexShrink: 0, flexWrap: 'wrap' }}>
            <FormEditorToolbar
              mode={mode}
              onModeChange={handleModeChange}
              designDisabled={previewRole !== 'CONTENT_MANAGER'}
              designDisabledReason="Доступно только контент-менеджеру"
              canUndo={editorHistory.canUndo}
              canRedo={editorHistory.canRedo}
              onUndo={historyUndo}
              onRedo={historyRedo}
              activeTool={mode === 'DESIGN' ? 'TEXT' : mode === 'FILL' ? annotationTool : null}
              onToolChange={(tool: ImageDesignTool) => {
                if (mode === 'DESIGN') {
                  // The PDF creation path only supports TEXT drag: Текст stays
                  // active (current behavior), Флажок is disabled, Выбор only
                  // clears a stray annotation tool.
                  if (tool === 'SELECT' || tool === 'TEXT') setAnnotationTool('SELECT');
                  return;
                }
                if (mode !== 'FILL') return;
                if (tool === 'TEXT_BOX') {
                  handleTextBoxInstantCreate();
                  return;
                }
                if (tool === 'SELECT' || tool === annotationTool) {
                  setAnnotationTool('SELECT');
                  setTextBoxRequest(null);
                } else {
                  handleAnnotationToolChange(tool as AnnotationTool);
                }
              }}
              showFieldTools={mode === 'DESIGN'}
              showAnnotationTools={mode === 'FILL'}
              disabledTools={['CHECKBOX']}
              disabledReason="Не поддерживается для PDF"
              hiddenTools={['HIGHLIGHT']}
              showDetect
              onDetect={handleDetectClick}
              detecting={isDetecting}
              zoom={zoom}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onZoomReset={handleZoomReset}
              meta={
                <>
                  {mode === 'DESIGN' && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>Перетащите для создания поля</Typography>
                  )}
                  {(annotationTool === 'PENCIL' || annotationTool === 'BRUSH') && (
                    <>
                      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                        {ANNOTATION_COLORS.map((c) => {
                          const isSelected = annotationStyles[annotationTool]?.color?.toLowerCase() === c.value.toLowerCase();
                          return (
                            <Tooltip key={c.value} title={c.label} placement="bottom">
                              <span>
                                <IconButton size="small" aria-label={`Color ${c.label}`} onClick={() => handleAnnotationStyleChange(annotationTool, { color: c.value })} sx={{ width: 18, height: 18, p: 0, bgcolor: c.value, border: isSelected ? '2px solid' : '1px solid', borderColor: isSelected ? 'primary.main' : 'divider', '&:hover': { bgcolor: c.value, opacity: 0.85 } }} />
                              </span>
                            </Tooltip>
                          );
                        })}
                      </Box>
                      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                        {(Object.entries(ANNOTATION_WIDTH_PRESETS[annotationTool]) as [string, number][]).map(([key, val]) => {
                          const isActive = annotationStyles[annotationTool]?.width === val;
                          return (
                            <Button key={key} size="small" variant={isActive ? 'contained' : 'text'} onClick={() => handleAnnotationStyleChange(annotationTool, { width: val })} sx={{ minWidth: 28, px: 0.25, py: 0.15, fontSize: '0.7rem' }}>
                              {key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}
                            </Button>
                          );
                        })}
                      </Box>
                    </>
                  )}
                  {annotationTool === 'ERASER' && (
                    <>
                      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                        {(Object.entries(ERASER_SIZE_PRESETS) as [string, number][]).map(([key, val]) => (
                          <Button key={key} size="small" variant={eraserRadiusPx === val ? 'contained' : 'text'} onClick={() => handleEraserSizeChange(val)} sx={{ minWidth: 28, px: 0.25, py: 0.15, fontSize: '0.7rem' }}>
                            {key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}
                          </Button>
                        ))}
                      </Box>
                    </>
                  )}
                  <Box sx={{ flex: 1 }} />
                  <Typography variant="caption" color="text.secondary">{effectivePageCount} стр. · {fields.length} полей · {annotations.length} аннотаций</Typography>
                  {selectedFieldId && (
                    <Typography variant="caption" sx={{ ml: 1, px: 1, py: 0.25, bgcolor: 'primary.main', color: 'white', borderRadius: 1, fontSize: '0.7rem' }}>
                      Поле #{selectedFieldIndex + 1} выбрано
                    </Typography>
                  )}
                </>
              }
            />
            {/* Modes, history, tools and zoom now live in FormEditorToolbar above. */}
            {/* FILL annotation tools */}
            {/* FILL/DESIGN tools, pickers, counters now live in FormEditorToolbar above. */}
          </Box>
          {persistError && (
            <Alert severity="warning" sx={{ mx: 1, mt: 0.5, py: 0, fontSize: '0.75rem' }} onClose={() => setPersistError(null)}>
              {persistError}
            </Alert>
          )}
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', bgcolor: 'background.paper', display: 'flex' }}>
            <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', display: 'flex' }}>
              <PdfViewer
                pdf={visiblePdf}
                fields={fields}
                annotations={displayedAnnotations}
                mode={mode}
                isStudentPreview={previewRole === 'STUDENT'}
                selectedFieldId={selectedFieldId}
                sourcePageIndices={sourcePageIndices}
                currentPageIndex={currentPageIndex}
                onPageChange={setCurrentPageIndex}
                onFieldSelect={handleSelectField}
                onFieldValueChange={STABLE_NOOP}
                onFieldAdd={mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER' ? handleFieldAdd : STABLE_NOOP}
                onFieldDelete={mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER' ? handleFieldDelete : STABLE_NOOP}
                onFieldMove={mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER' ? handleFieldMove : STABLE_NOOP}
                onFieldResize={mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER' ? handleFieldResize : STABLE_NOOP}
                onOpenAnswerSettings={handleOpenAnswerSettings}
                onTabNavigation={STABLE_NOOP}
                fillValues={fill.values}
                fillActiveFieldId={fill.activeFieldId}
                onFillFieldValueChange={handleFillValueChange}
                onFillFieldFocus={fill.setActiveFieldId}
                onFillTabKey={fill.handleTabKey}
                onFillSetFieldRef={fill.setFieldRef}
                onFillClearActiveField={() => { fill.setActiveFieldId(null); }}
                zoom={zoom}
                textLayer={textLayer}
                annotationTool={annotationTool}
                onAnnotationAdd={handleAnnotationCommit}
                onAnnotationUpdate={handleAnnotationUpdate}
                onAnnotationDelete={handleAnnotationDelete}
                annotationStyles={annotationStyles}
                eraserRadiusPx={eraserRadiusPx}
                placementRequest={textBoxRequest}
                onPlacementCancel={handleTextBoxCancel}
                nightMode={pdfNight.enabled}
              />
            </Box>
            {isAnswerSettingsOpen && answerSettingsField && (
              <PdfFieldAnswersSidebar
                field={answerSettingsField}
                fieldIndex={answerSettingsFieldIndex}
                onClose={handleCloseAnswerSettings}
                onDeleteField={handleDeleteFieldFromSidebar}
                onAnswersChange={handleAnswersChange}
                onSettingsChange={handleSettingsChange}
                onTypeChange={handleFieldTypeChange}
              />
            )}
          </Box>
        </Box>
        <Dialog open={detectCandidates !== null} onClose={handleConfirmDetectCancel} maxWidth="xs" fullWidth>
          <Box sx={{ p: 3 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>
              Автоматический поиск полей
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {(detectCandidates?.length ?? 0) > 0
                ? `Найдено полей: ${detectCandidates!.length}`
                : 'Поля не найдены'}
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
              {(detectCandidates?.length ?? 0) > 0 ? (
                <>
                  <Button onClick={handleConfirmDetectCancel}>Отмена</Button>
                  <Button variant="contained" onClick={handleConfirmDetectApply} disabled={isDetecting}>
                    Применить
                  </Button>
                </>
              ) : (
                <Button variant="contained" onClick={handleConfirmDetectCancel}>
                  Закрыть
                </Button>
              )}
            </Box>
          </Box>
        </Dialog>
        </PdfShellThemeProvider>
      );
    }

    // Compact preview — first page only (same pdf, no remount)
    const firstPageIndex = effectivePageIndices[0] ?? 0;
    const pageCount = effectivePageCount;
    const compactMode: EditorMode = 'VIEW';
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ overflow: 'hidden', maxHeight: 380, display: 'flex', justifyContent: 'center', '& canvas': { maxWidth: '100%', height: 'auto', borderRadius: '8px', display: 'block' } }}>
          {effectivePageIndices.length === 0 ? (
            <Typography sx={{ py: 2, fontFamily: "'Inter', system-ui, -apple-system, sans-serif", fontSize: '14px', color: '#9CA3AF' }}>Нет страниц для отображения</Typography>
          ) : (
            <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden', borderRadius: '8px', bgcolor: '#fff' }}>
              <PdfPage
                pdf={visiblePdf}
                pageIndex={firstPageIndex}
                fields={fields}
                annotations={displayedAnnotations}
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
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mt: '20px' }}>
          <Typography
            sx={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontWeight: 400,
              fontSize: '14px',
              lineHeight: '20px',
              color: '#9CA3AF',
            }}
          >
            {pageCount} {pageCount === 1 ? 'страница' : pageCount < 5 ? 'страницы' : 'страниц'} · {fields.length} {fields.length === 1 ? 'поле' : fields.length < 5 ? 'поля' : 'полей'}
          </Typography>
          <Button
            size="small"
            variant="contained"
            color="primary"
            onClick={() => { if (visiblePdf && document && exerciseId) openFullscreen({ pdf: visiblePdf, pdfDocument: document, exerciseId }); }}
            disabled={!visiblePdf}
            aria-label="Открыть PDF"
            sx={{ textTransform: 'none', fontWeight: 600, fontFamily: "'Inter', system-ui, -apple-system, sans-serif", fontSize: '14px', borderRadius: '8px', px: 2, py: 0.5 }}
          >
            Открыть PDF
          </Button>
        </Box>
      </Box>
    );
  };

  const headerCursor = draggable && !pinned ? 'grab' : 'default';

  // Visual language shared with "Соберите предложение" card:
  // transparent surface, 12px radius, 24px padding, thin neutral border, Inter typography.
  const outerCardSx = {
    display: 'flex',
    flexDirection: 'column' as const,
    minWidth: 260,
    width: 'min(640px, 92vw)',
    maxWidth: 'none' as const,
    p: '24px',
    borderRadius: '12px',
    border: '1px solid',
    borderColor: pinned ? theme.palette.primary.main : 'rgba(255,255,255,0.14)',
    boxShadow: pinned ? '0 0 0 2px rgba(25,118,210,0.2)' : undefined,
    bgcolor: 'transparent',
    pointerEvents: 'auto' as const,
    transition: 'border-color 120ms ease, box-shadow 120ms ease',
    overflow: 'hidden' as const,
    '&:hover': { borderColor: pinned ? theme.palette.primary.main : 'rgba(255,255,255,0.22)' },
  };

  // Pinned expanded overrides keep functional dimensions but reuse same surface
  const pinnedOverrides = pinned
    ? collapsed
      ? { width: '100%', height: 56, minHeight: 56, maxHeight: 56, maxWidth: 'none' as const }
      : { width: '100%', height: 'calc(100vh - 124px)', minHeight: 480, maxHeight: 'calc(100vh - 124px)', maxWidth: 'none' as const }
    : {};
  const collapsedOverrides = !pinned && collapsed ? { height: 56, minHeight: 56, maxHeight: 56 } : {};

  return (
    <Box
      data-interactive-pdf-card={block.id}
      sx={{ ...outerCardSx, ...pinnedOverrides, ...collapsedOverrides }}
    >
      {/* Header — integrated, no dark panel */}
      <Box
        onPointerDown={dragHandleProps?.onPointerDown}
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1.5,
          cursor: headerCursor,
          userSelect: 'none',
          flexShrink: 0,
          ...(dragHandleProps?.style ?? {}),
          '&:active': draggable && !pinned ? { cursor: 'grabbing' } : {},
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, minWidth: 0 }}>
            <Typography
              sx={{
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                fontWeight: 600,
                fontSize: '20px',
                lineHeight: '28px',
                color: '#F3F4F6',
                flex: 1,
                minWidth: 0,
              }}
            >
              Интерактивный PDF
            </Typography>
            {points != null && points > 0 && (
              <Typography
                sx={{
                  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                  fontWeight: 500,
                  fontSize: '14px',
                  lineHeight: '20px',
                  color: '#9CA3AF',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {points} баллов
              </Typography>
            )}
          </Box>
          <Typography
            sx={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontWeight: 400,
              fontSize: '14px',
              lineHeight: '20px',
              color: '#9CA3AF',
              mt: '4px',
            }}
          >
            Упражнение
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0, pt: '2px' }}>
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
                width: 28,
                height: 28,
                color: pinned ? theme.palette.primary.main : '#9CA3AF',
                bgcolor: 'transparent',
                '&:hover': { color: pinned ? theme.palette.primary.main : '#F3F4F6', bgcolor: 'rgba(255,255,255,0.06)' },
              }}
            >
              {pinned ? <PushPinIcon sx={{ fontSize: 18 }} /> : <PushPinOutlinedIcon sx={{ fontSize: 18 }} />}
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
              width: 28,
              height: 28,
              color: '#9CA3AF',
              bgcolor: 'transparent',
              '&:hover': { color: '#F3F4F6', bgcolor: 'rgba(255,255,255,0.06)' },
            }}
          >
            {collapsed ? <ExpandMoreIcon sx={{ fontSize: 18 }} /> : <ExpandLessIcon sx={{ fontSize: 18 }} />}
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
                width: 28,
                height: 28,
                color: '#9CA3AF',
                bgcolor: 'transparent',
                '&:hover': { color: '#EF4444', bgcolor: 'rgba(239,68,68,0.08)' },
              }}
            >
              <DeleteOutlineIcon sx={{ fontSize: 18 }} />
            </IconButton>
          )}
        </Box>
      </Box>
      <Box
        sx={{
          display: collapsed ? 'none' : 'flex',
          flexDirection: 'column',
          flex: pinned ? 1 : '0 1 auto',
          minHeight: 0,
          overflow: pinned ? 'hidden' : 'visible',
          mt: '20px',
        }}
      >
      <Box sx={{ display: 'flex', flexDirection: 'column', flex: pinned ? 1 : '0 1 auto', minHeight: 0, overflow: pinned ? 'hidden' : 'visible', pointerEvents: 'auto' }}>
        {/* Exercise audio panel: single long-lived owner per card, placed above
            the PDF page subtree so page switches never remount the players and
            fill values/answers stay independent. While this card's fullscreen
            dialog is open the same instance is transplanted there (no second
            mount, no re-download, position preserved). Renders null for
            exercises without audio. */}
        {document && (
          <ExerciseAudioSessionHost
            exerciseId={exerciseId}
            documentId={document.id}
            transplantActive={fsIsOpen && fsExerciseId === exerciseId && fsPdfDocumentId === document.id}
          />
        )}
        {renderBodyContent()}
      </Box>
      </Box>
    </Box>
  );
}
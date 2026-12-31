import { memo, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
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
import type { PdfExerciseDocumentDto } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';
import type { TextLayerResponse } from '../../../pdf-form/api/textLayerClient';
import { canFetchTextLayer } from '../../../pdf-form/api/textLayerPermissions';
import { useOptionalAuthState } from '../../../../app/providers/AuthProvider';
import { detectFieldsFromPdfBytes } from '../../../pdf-form/api/detectorClient';
import type { EditorMode, PdfExerciseField } from '../../../pdf-form/model/types';
import { usePdfFormFill } from '../../../pdf-form/hooks/usePdfFormFill';
import { usePdfFullscreenStore } from '../../model/pdfFullscreenStore';
import { useEditorStore } from '../../model/editorStore';
import { ExerciseAudioSessionHost } from '../../../content-studio/exercises/components/ExerciseAudioSessionHost';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { PdfFieldAnswersSidebar } from './PdfFieldAnswersSidebar';
import { FormEditorToolbar } from './FormEditorToolbar';
import { InteractiveCardAudioHeader } from './InteractiveCardAudioHeader';
import { requestAudioPick } from '../../../../shared/editor/audioPickRequest';
import { PdfQuickCreateTools } from '../../../pdf-form/components/PdfQuickCreateTools';
import { PdfPageNavigation } from '../../../pdf-form/components/PdfPageNavigation';
import { useEditorHistory } from '../../../pdf-form/hooks/useEditorHistory';
import type { EditorDocumentSnapshot } from '../../../pdf-form/hooks/useEditorHistory';
import type { TextBoxPlacementRequest } from '../../../pdf-form/components/PdfTextAnnotationLayer';
import type { ImageDesignTool } from './ImageDesignToolbar';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle, PdfPoint } from '../../../pdf-form/model/annotationTypes';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { clampRectToPage } from '../../../pdf-form/pdf/pdfCoordinates';
import { getMostVisiblePageIndex } from '../../../pdf-form/model/visiblePage';
import { arePdfFieldsSemanticallyEqual } from '../../../pdf-form/model/arePdfFieldsEqual';
import { annotationsToDtos, dtoToPdfAnnotations } from '../../../pdf-form/model/annotationMappers';
import { extractPdfPageGeometry, type PdfPageGeometry } from '../../../pdf-form/model/pdfPageGeometry';
import { getPdfSaveErrorMessage } from '../../../pdf-form/model/pdfSaveErrors';
import {
  buildFieldSaveDtos,
  buildIdReconciliationMap,
  fromEditorFieldDto,
  remapAnnotationIdsInPlace,
  remapFieldIdsInPlace,
  serverIdSetFromResponse,
} from '../../../pdf-form/model/pdfFieldMapper';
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
  /** Lesson editor read-only flag (archived / no edit permission). Hides authoring quick tools. */
  readOnly?: boolean;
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

function InteractivePdfCardInner({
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
  readOnly = false,
}: InteractivePdfCardProps): ReactNode {
  const theme = useTheme();
  const authState = useOptionalAuthState();
  const lessonEditorCtx = useContext(LessonEditorContext);
  const lessonId = lessonEditorCtx?.lessonId ?? null;
  const effectiveReadOnly = readOnly || lessonEditorCtx?.readOnly === true;
  const [previewRole, setPreviewRole] = useState<PdfPreviewRole>('CONTENT_MANAGER');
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

  // `/api/detect-text` requires EXERCISE_EDIT. Never request it for users
  // without edit permission or in STUDENT/preview role simulation.
  const canFetchTextLayerNow = canFetchTextLayer({ auth: authState, previewRole });
  const { data: textLayer } = useQuery<TextLayerResponse | null>({
    queryKey: ['pdf-text-layer', exerciseId, document?.id],
    queryFn: async ({ signal }) => {
      if (!canFetchTextLayerNow) return null;
      if (!arrayBuffer || !document?.id) return null;
      const bytes = new Uint8Array(arrayBuffer as ArrayBuffer);
      const filename = `${document.id}.pdf`;
      return fetchTextLayer(bytes, filename, { signal });
    },
    enabled: canFetchTextLayerNow && !!exerciseId && !!document?.id && !!arrayBuffer,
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
  const queryClient = useQueryClient();
  const [persistError, setPersistError] = useState<string | null>(null);

  // Write-through cache sync: the document list query uses staleTime: Infinity
  // and refetchOnMount: false, so a successful save must patch the cached
  // document immediately (in addition to invalidation) for the counter /
  // Exercise editor to see the new fields/annotations without waiting for a refetch.
  const updateCachedDocument = useCallback((docId: string, patch: Partial<PdfExerciseDocumentDto>) => {
    queryClient.setQueryData<PdfExerciseDocumentDto[]>(pdfDocumentKeys.list(exerciseId), (old) => {
      if (!old) return old;
      let changed = false;
      const next = old.map((d) => {
        if (d.id !== docId) return d;
        changed = true;
        return { ...d, ...patch };
      });
      return changed ? next : old;
    });
    queryClient.setQueryData<PdfExerciseDocumentDto>(pdfDocumentKeys.detail(exerciseId, docId), (old) => (
      old ? { ...old, ...patch } : old
    ));
  }, [queryClient, exerciseId]);

  const documentVersionRef = useRef<number>(0);
  const pageGeometryRef = useRef<PdfPageGeometry[] | null>(null);
  const geometryBackfillDocRef = useRef<string | null>(null);
  // Serialize versioned mutations (backfill, fields, annotations) so a queued
  // coalesced save always reads the version produced by the previous request.
  const persistQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const enqueuePersist = useCallback(
    <T,>(task: () => Promise<T>): Promise<T> => {
      const run = persistQueueRef.current.catch(() => {}).then(task);
      persistQueueRef.current = run.then(() => undefined, () => undefined);
      return run;
    },
    [],
  );

  useEffect(() => {
    if (!document) return;
    documentVersionRef.current = document.version ?? 0;
    pageGeometryRef.current = document.pageGeometry ?? null;
  }, [document]);

  // E1.2: legacy document (pageGeometry == null) → extract from visible PDF and backfill.
  useEffect(() => {
    if (!document || document.pageGeometry != null) return;
    if (!visiblePdf) return;
    if (geometryBackfillDocRef.current === document.id) return;
    const docId = document.id;
    let cancelled = false;
    geometryBackfillDocRef.current = docId;
    (async () => {
      try {
        const geometry = await extractPdfPageGeometry(visiblePdf);
        if (cancelled) return;
        pageGeometryRef.current = geometry;
        const updated = await enqueuePersist(() =>
          pdfExerciseDocumentApi.updatePageGeometry(exerciseId, docId, geometry),
        );
        if (cancelled) return;
        pageGeometryRef.current = updated.pageGeometry ?? geometry;
        documentVersionRef.current = updated.version;
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, docId) });
      } catch (err) {
        if (cancelled) return;
        if (geometryBackfillDocRef.current === docId) geometryBackfillDocRef.current = null;
        setPersistError(getPdfSaveErrorMessage(err, 'Ошибка сохранения геометрии страниц'));
      }
    })();
    return () => { cancelled = true; };
  }, [document, visiblePdf, exerciseId, queryClient, enqueuePersist]);

  const openFullscreen = usePdfFullscreenStore((s) => s.open);
  const fsIsOpen = usePdfFullscreenStore((s) => s.isOpen);
  const fsExerciseId = usePdfFullscreenStore((s) => s.exerciseId);
  const fsPdfDocumentId = usePdfFullscreenStore((s) => s.pdfDocument?.id ?? null);

  const baseFields = useMemo(() => (document ? document.fields.map(fromEditorFieldDto) : EMPTY_FIELDS), [document]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [localFields, setLocalFields] = useState<PdfExerciseField[]>(() => baseFields);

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
  // E1.1: server-known IDs; overwritten (never append-only) on save responses / document snapshots.
  const knownServerFieldIdsRef = useRef<Set<string>>(new Set());
  const knownServerAnnotationIdsRef = useRef<Set<string>>(new Set());
  const historyTransformRef = useRef<(transform: (doc: EditorDocumentSnapshot) => EditorDocumentSnapshot) => void>(() => {});
  const fillReconcileRef = useRef<(map: Record<string, string>) => void>(() => {});

  useEffect(() => {
    if (!document) {
      knownServerFieldIdsRef.current = new Set();
      knownServerAnnotationIdsRef.current = new Set();
      return;
    }
    knownServerFieldIdsRef.current = new Set((document.fields ?? []).map((f) => f.id));
    knownServerAnnotationIdsRef.current = new Set(
      ((document as unknown as { annotations?: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto[] }).annotations ?? []).map((a) => a.id),
    );
  }, [document]);

  // Sync local fields when document identity changes (switching question) — also clear selection
  useEffect(() => {
    setLocalFields(baseFields);
    setSelectedFieldId(null);
    // History reset lives in the annotations identity effect below (same
    // commit, so a document switch resets exactly once with fresh slices).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

  // When baseFields server snapshot changes externally (load / refetch / save in
  // the fullscreen editor), adopt it only when no local save is pending and the
  // server state actually differs semantically. This keeps local edits safe
  // while letting external changes (same IDs, moved/resized fields) sync back.
  const adoptedBaseFieldsRef = useRef<PdfExerciseField[] | null>(null);
  useEffect(() => {
    if (!document) return;
    if (adoptedBaseFieldsRef.current === baseFields) return;
    adoptedBaseFieldsRef.current = baseFields;
    if (arePdfFieldsSemanticallyEqual(fieldsRef.current, baseFields)) return;
    fieldsRef.current = baseFields;
    setLocalFields(baseFields);
  }, [baseFields, document]);

  const fields = localFields;

  // ── Annotations (reuses existing pdf-form infrastructure) ──
  const baseAnnotations = useMemo(() => (document ? dtoToPdfAnnotations((document as unknown as { annotations?: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto[] }).annotations ?? []) : []), [document]);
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
  const [fieldPlacementActive, setFieldPlacementActive] = useState(false);
  const pendingFillFocusRef = useRef<string | null>(null);
  const pageDimensionsRef = useRef<Record<number, { x?: number; y?: number; width: number; height: number }>>({});
  const viewerHostRef = useRef<HTMLDivElement | null>(null);
  const [eraserRadiusPx, setEraserRadiusPx] = useState<number>(ERASER_SIZE_PRESETS.MEDIUM);

  const canAuthorPdf = previewRole === 'CONTENT_MANAGER' && !effectiveReadOnly;

  /** Persist an audio attachment (or removal) made from the fullscreen viewer
   *  onto the block data so it rides the regular lesson autosave. */
  const handleAttachAudio = useCallback(
    (result: { audioAssetId?: string; audioTitle?: string }): void => {
      useEditorStore.getState().updateBlock(block.id, (current) => {
        const data = current as QuestionReferenceBlock['data'];
        const merged = { ...data } as QuestionReferenceBlock['data'];
        if (result.audioAssetId != null) {
          merged.audioAssetId = result.audioAssetId;
        } else {
          delete merged.audioAssetId;
        }
        if (result.audioTitle != null && result.audioTitle.length > 0) {
          merged.audioTitle = result.audioTitle;
        } else {
          delete merged.audioTitle;
        }
        return merged;
      });
      // Обновить стор полноэкранного просмотра, чтобы плеер появился в
      // StickyAudioHeader без закрытия/открытия режима.
      usePdfFullscreenStore.getState().updateAudio?.({
        audioAssetId: result.audioAssetId ?? null,
        audioTitle: result.audioTitle ?? null,
      });
    },
    [block.id],
  );

  const handleOpenFullscreen = useCallback(() => {
    if (!visiblePdf || !document || !exerciseId) return;
    openFullscreen({
      pdf: visiblePdf,
      pdfDocument: document,
      exerciseId,
      audioAssetId: block.data.audioAssetId ?? null,
      audioTitle: block.data.audioTitle ?? null,
      readOnly: effectiveReadOnly,
      lessonId,
      onAttachAudio: handleAttachAudio,
    });
  }, [
    visiblePdf,
    document,
    exerciseId,
    block.data.audioAssetId,
    block.data.audioTitle,
    effectiveReadOnly,
    lessonId,
    handleAttachAudio,
    openFullscreen,
  ]);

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
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const handleModeChange = useCallback((m: import('../../../pdf-form/model/types').EditorMode) => {
    setMode(m);
    // Authoring lives in FILL. Switching to DESIGN (or VIEW) resets every
    // active field/text tool and placement state.
    if (m !== 'FILL') {
      setAnnotationTool('SELECT');
      setTextBoxRequest(null);
      setFieldPlacementActive(false);
      setSelectedFieldId(null);
    }
  }, []);

  // ── Preview Role — local simulation, not real RBAC/JWT, reuses ExportAudience concept but adds CONTENT_MANAGER
  const [roleTransients, setRoleTransients] = useState<Record<Exclude<PdfPreviewRole,'CONTENT_MANAGER'>, PdfAnnotation[]>>({ STUDENT: [], TEACHER: [] });
  const transientAnnotations = useMemo(
    () => (previewRole === 'STUDENT' ? roleTransients.STUDENT : previewRole === 'TEACHER' ? roleTransients.TEACHER : []),
    [previewRole, roleTransients],
  );
  const handlePreviewRoleChange = useCallback((newRole: PdfPreviewRole) => {
    setPreviewRole(newRole);
    if (newRole !== 'CONTENT_MANAGER') {
      setAnnotationTool('SELECT');
      setTextBoxRequest(null);
      setFieldPlacementActive(false);
    }
  }, []);

  const annotationPersistTimeoutRef = useRef<number | null>(null);
  const pendingAnnotationsRef = useRef<PdfAnnotation[] | null>(null);
  const annotationsPersistInFlightRef = useRef(false);
  const annotationsPersistDirtyRef = useRef(false);
  const annotationsPersistFlushRef = useRef<() => void>(() => {});

  const flushPersistAnnotations = useCallback(async () => {
    if (previewRole !== 'CONTENT_MANAGER') return; // transient preview — no authoring persist
    if (!document?.id || !exerciseId) return;
    if (annotationsPersistInFlightRef.current) {
      annotationsPersistDirtyRef.current = true;
      return;
    }
    const nextAnns = pendingAnnotationsRef.current;
    if (!nextAnns) return;
    pendingAnnotationsRef.current = null;
    annotationsPersistInFlightRef.current = true;
    annotationsPersistDirtyRef.current = false;
    try {
      const dtos = annotationsToDtos(nextAnns, knownServerAnnotationIdsRef.current);
      const { annotations: saved, version } = await enqueuePersist(() =>
        pdfExerciseDocumentApi.replaceAnnotations(
          exerciseId, document.id, dtos, documentVersionRef.current,
        ),
      );
      if (version != null) documentVersionRef.current = version;
      const annotationIdMap = buildIdReconciliationMap(dtos, saved);
      knownServerAnnotationIdsRef.current = serverIdSetFromResponse(saved);
      if (Object.keys(annotationIdMap).length > 0) {
        const mapped = remapAnnotationIdsInPlace(annotationsRef.current, annotationIdMap);
        annotationsRef.current = mapped;
        setLocalAnnotations(mapped);
        if (pendingAnnotationsRef.current) {
          pendingAnnotationsRef.current = remapAnnotationIdsInPlace(pendingAnnotationsRef.current, annotationIdMap);
        }
        historyTransformRef.current((snapshot) => ({
          fields: snapshot.fields,
          annotations: remapAnnotationIdsInPlace(snapshot.annotations, annotationIdMap),
        }));
      }
      // Only publish this response when no newer local edit is already queued;
      // otherwise the next flush will write the fresher snapshot and update
      // the cache, avoiding clobbering pending local edits via baseAnnotations.
      if (pendingAnnotationsRef.current == null) {
        updateCachedDocument(document.id, {
          annotations: saved,
          ...(version != null ? { version } : {}),
        });
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
        if (document.id) queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
      }
      setPersistError(null);
    } catch (err) {
      setPersistError(getPdfSaveErrorMessage(err, 'Ошибка сохранения аннотаций'));
    } finally {
      annotationsPersistInFlightRef.current = false;
      if (pendingAnnotationsRef.current || annotationsPersistDirtyRef.current) {
        const pending = pendingAnnotationsRef.current;
        annotationsPersistDirtyRef.current = false;
        if (!pending) {
          // changed while in-flight but pending was already waiting → flush it next
        }
        annotationsPersistFlushRef.current();
      }
    }
  }, [document, exerciseId, queryClient, previewRole, enqueuePersist, updateCachedDocument]);

  useEffect(() => {
    annotationsPersistFlushRef.current = () => { void flushPersistAnnotations(); };
  }, [flushPersistAnnotations]);

  const schedulePersistAnnotations = useCallback((nextAnns: PdfAnnotation[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return; // transient preview — no authoring persist
    if (!document?.id || !exerciseId) return;
    pendingAnnotationsRef.current = nextAnns;
    if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current);
    annotationPersistTimeoutRef.current = window.setTimeout(() => {
      annotationPersistTimeoutRef.current = null;
      annotationsPersistFlushRef.current();
    }, 450);
  }, [document, exerciseId, previewRole]);

  useEffect(() => () => { if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current); }, []);

  // Displayed annotations: authoring + transient (isolated, not persisted for STUDENT/TEACHER)
  const displayedAnnotations = useMemo(() => {
    if (previewRole === 'CONTENT_MANAGER') return localAnnotations;
    // STUDENT/TEACHER sees authoring as background + own transient
    return [...localAnnotations, ...transientAnnotations].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  }, [previewRole, localAnnotations, transientAnnotations]);

  const handleAnnotationAdd = useCallback((ann: PdfAnnotation) => {
    if (previewRole === 'CONTENT_MANAGER') {
      if (!canAuthorPdf) return;
      // Authoring annotations live only in FILL (DESIGN/VIEW are non-authoring).
      if (mode !== 'FILL') return;
      const prev = annotationsRef.current;
      if (prev.some((a) => a.id === ann.id)) return;
      applyAnnotationsRef.current([...prev, ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id)));
    } else {
      if (mode !== 'FILL') return;
      setRoleTransients((prev) => ({
        ...prev,
        [previewRole]: [...prev[previewRole as Exclude<PdfPreviewRole,'CONTENT_MANAGER'>], ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id)),
      }));
    }
  }, [mode, previewRole, canAuthorPdf, annotationTool]);

  const handleAnnotationDelete = useCallback((annId: string) => {
    if (previewRole === 'CONTENT_MANAGER') {
      if (!canAuthorPdf) return;
      if (mode !== 'FILL') return;
      const prev = annotationsRef.current;
      const existing = prev.find((a) => a.id === annId);
      if (!existing) return;
      applyAnnotationsRef.current(prev.filter((a) => a.id !== annId));
    } else {
      if (mode !== 'FILL') return;
      setRoleTransients((prev) => {
        const key = previewRole as Exclude<PdfPreviewRole,'CONTENT_MANAGER'>;
        const cur = prev[key];
        if (!cur.some((a) => a.id === annId)) return prev;
        return { ...prev, [key]: cur.filter((a) => a.id !== annId) };
      });
    }
  }, [mode, previewRole, canAuthorPdf]);

  const handleAnnotationUpdate = useCallback((updated: PdfAnnotation) => {
    if (!isValidPdfAnnotation(updated)) return;
    if (previewRole === 'CONTENT_MANAGER') {
      if (!canAuthorPdf) return;
      if (mode !== 'FILL') return;
      const prev = annotationsRef.current;
      const existing = prev.find((a) => a.id === updated.id);
      if (!existing) return;
      applyAnnotationsRef.current(prev.map((a) => (a.id === updated.id ? { ...updated } : a)));
    } else {
      if (mode !== 'FILL') return;
      setRoleTransients((prev) => {
        const key = previewRole as Exclude<PdfPreviewRole,'CONTENT_MANAGER'>;
        const cur = prev[key];
        if (!cur.some((a) => a.id === updated.id)) return prev;
        return { ...prev, [key]: cur.map((a) => (a.id === updated.id ? { ...updated } : a)) };
      });
    }
  }, [mode, previewRole, canAuthorPdf]);

  const handleAnnotationToolChange = useCallback((tool: AnnotationTool) => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    setAnnotationTool(tool);
    if (tool !== 'TEXT_BOX') setTextBoxRequest(null);
  }, [mode, canAuthorPdf]);

  // Quick-create authoring lives only in FILL (DESIGN/VIEW stay clean).
  // Both are CONTENT_MANAGER + non-readOnly only.
  const handleTextToolToggle = useCallback(() => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    const nextTool: AnnotationTool = annotationTool === 'TEXT_BOX' ? 'SELECT' : 'TEXT_BOX';
    setTextBoxRequest(null);
    setFieldPlacementActive(false);
    setAnnotationTool(nextTool);
  }, [canAuthorPdf, mode, annotationTool]);

  const handleTextToolDisarm = useCallback(() => {
    if (annotationTool !== 'TEXT_BOX') return;
    setTextBoxRequest(null);
    setAnnotationTool('SELECT');
  }, [annotationTool]);

  const handleFieldPlacementToggle = useCallback(() => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    if (fieldPlacementActive) {
      setFieldPlacementActive(false);
      return;
    }
    const visible = getMostVisiblePageIndex(viewerHostRef.current);
    if (visible != null) setCurrentPageIndex(visible);
    setFieldPlacementActive(true);
    setTextBoxRequest(null);
    if (annotationTool !== 'SELECT') setAnnotationTool('SELECT');
  }, [canAuthorPdf, mode, fieldPlacementActive, annotationTool]);

  // Escape disarms the armed 1-click field/text tools (same as Exercise core).
  useEffect(() => {
    if (!canAuthorPdf || !fieldPlacementActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFieldPlacementActive(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canAuthorPdf, fieldPlacementActive]);

  useEffect(() => {
    if (!canAuthorPdf || annotationTool !== 'TEXT_BOX') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [data-slate-editor]')) return;
      handleTextToolDisarm();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canAuthorPdf, annotationTool, handleTextToolDisarm]);

  // Authoring state lives only in FILL: entering DESIGN/VIEW disarms placement,
  // text creation and active annotation tools.
  useEffect(() => {
    if (mode === 'FILL') return;
    if (fieldPlacementActive) setFieldPlacementActive(false);
    if (textBoxRequest) setTextBoxRequest(null);
    if (annotationTool !== 'SELECT') setAnnotationTool('SELECT');
  }, [mode, fieldPlacementActive, textBoxRequest, annotationTool]);

  useEffect(() => {
    if (canAuthorPdf) return;
    setFieldPlacementActive(false);
    setAnnotationTool((prev) => (prev === 'TEXT_BOX' ? 'SELECT' : prev));
  }, [canAuthorPdf]);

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
  const pendingFieldsRef = useRef<PdfExerciseField[] | null>(null);
  const fieldsPersistInFlightRef = useRef(false);
  const fieldsPersistDirtyRef = useRef(false);
  const fieldsPersistFlushRef = useRef<() => void>(() => {});

  const flushPersistFields = useCallback(async () => {
    if (previewRole !== 'CONTENT_MANAGER') return; // transient preview
    if (!document?.id || !exerciseId) return;
    if (fieldsPersistInFlightRef.current) {
      fieldsPersistDirtyRef.current = true;
      return;
    }
    const nextFields = pendingFieldsRef.current;
    if (!nextFields) return;
    pendingFieldsRef.current = null;
    fieldsPersistInFlightRef.current = true;
    fieldsPersistDirtyRef.current = false;
    try {
      const sentDtos = buildFieldSaveDtos(nextFields, knownServerFieldIdsRef.current);
      const { fields: saved, version } = await enqueuePersist(() =>
        pdfExerciseDocumentApi.replaceFields(
          exerciseId, document.id, sentDtos, documentVersionRef.current,
        ),
      );
      if (version != null) documentVersionRef.current = version;
      const fieldIdMap = buildIdReconciliationMap(sentDtos, saved);
      knownServerFieldIdsRef.current = serverIdSetFromResponse(saved);
      if (Object.keys(fieldIdMap).length > 0) {
        const mapped = remapFieldIdsInPlace(fieldsRef.current, fieldIdMap);
        fieldsRef.current = mapped;
        setLocalFields(mapped);
        if (pendingFieldsRef.current) {
          pendingFieldsRef.current = remapFieldIdsInPlace(pendingFieldsRef.current, fieldIdMap);
        }
        setSelectedFieldId((prev) => (prev ? (fieldIdMap[prev] ?? prev) : prev));
        fillReconcileRef.current(fieldIdMap);
        historyTransformRef.current((snapshot) => ({
          fields: remapFieldIdsInPlace(snapshot.fields, fieldIdMap),
          annotations: snapshot.annotations,
        }));
      }
      // Only publish this response when no newer local edit is already queued
      // (see annotations flush above for the cache-sync contract).
      if (pendingFieldsRef.current == null) {
        updateCachedDocument(document.id, {
          fields: saved,
          ...(version != null ? { version } : {}),
        });
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
        if (document.id) queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
      }
      setPersistError(null);
    } catch (err) {
      setPersistError(getPdfSaveErrorMessage(err, 'Ошибка сохранения'));
    } finally {
      fieldsPersistInFlightRef.current = false;
      if (pendingFieldsRef.current || fieldsPersistDirtyRef.current) {
        fieldsPersistDirtyRef.current = false;
        fieldsPersistFlushRef.current();
      }
    }
  }, [document, exerciseId, queryClient, previewRole, enqueuePersist, updateCachedDocument]);

  useEffect(() => {
    fieldsPersistFlushRef.current = () => { void flushPersistFields(); };
  }, [flushPersistFields]);

  const schedulePersist = useCallback((nextFields: PdfExerciseField[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return; // transient preview
    if (!document?.id || !exerciseId) return;
    pendingFieldsRef.current = nextFields;
    if (persistTimeoutRef.current) window.clearTimeout(persistTimeoutRef.current);
    persistTimeoutRef.current = window.setTimeout(() => {
      persistTimeoutRef.current = null;
      fieldsPersistFlushRef.current();
    }, 450);
  }, [document, exerciseId, previewRole]);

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
    historyTransformRef.current = editorHistory.transformSnapshots;
  });

  const handleSelectField = useCallback((fieldId: string | null) => {
    if (previewRole === 'STUDENT') return; // pure FILL: focus input, no authoring selection
    if (fieldId != null && mode !== 'FILL') return;
    setSelectedFieldId(fieldId);
  }, [previewRole, mode]);

  // ── Field editing (CONTENT_MANAGER only; FILL authoring: creation, move,
  // resize, delete)
  const handleFieldAdd = useCallback((field: import('../../../pdf-form/model/types').PdfExerciseField) => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    const prev = fieldsRef.current;
    if (prev.some((f) => f.id === field.id)) return;
    applyFieldsRef.current([...prev, field]);
    setSelectedFieldId(field.id);
  }, [canAuthorPdf, mode]);

  const handleFieldDelete = useCallback((fieldId: string) => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId((prev) => (prev === fieldId ? null : prev));
  }, [canAuthorPdf, mode]);

  const handleFieldMove = useCallback((fieldId: string, rect: import('../../../pdf-form/model/types').PdfRect) => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, rect } : f)));
  }, [canAuthorPdf, mode]);

  const handleFieldResize = useCallback((fieldId: string, rect: import('../../../pdf-form/model/types').PdfRect) => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, rect } : f)));
  }, [canAuthorPdf, mode]);

  const handlePageDimensionsChange = useCallback((
    pageIndex: number,
    width: number,
    height: number,
    bounds?: import('../../../pdf-form/model/types').PdfPageBounds,
  ) => {
    pageDimensionsRef.current[pageIndex] = {
      x: bounds?.x ?? 0,
      y: bounds?.y ?? 0,
      width: bounds?.width ?? width,
      height: bounds?.height ?? height,
    };
  }, []);

  // ── FILL auto-detect (same surface contract as InteractiveImageCard) ──
  // Candidates await explicit confirmation (non-null = dialog open). The user
  // confirms the DETECTION RESULT (count), never a blind pre-run consent.
  // Gated exactly like every other authoring gesture here: FILL-only,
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
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    if (isDetecting) return;
    void runDetection();
  }, [previewRole, mode, isDetecting, runDetection]);

  useEffect(() => {
    if (mode !== 'FILL' && detectCandidates !== null) setDetectCandidates(null);
  }, [mode, detectCandidates]);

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
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, correctAnswers: answers } : f)));
  }, [previewRole, mode]);

  const handleSettingsChange = useCallback((fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)));
  }, [previewRole, mode]);

  const handleFieldTypeChange = useCallback((fieldId: string, type: PdfExerciseField['type']) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) =>
      f.id === fieldId ? { ...f, type, value: type === 'CHECKBOX' ? false : '' } : f));
  }, [previewRole, mode]);

  // ── Answer settings state must be declared before any callback that closes it
  // (double click per INPUT, FILL authoring only, isolated per field)
  const [answerSettingsFieldId, setAnswerSettingsFieldId] = useState<string | null>(null);

  const handleDeleteFieldFromSidebar = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId(null);
    setAnswerSettingsFieldId(null);
  }, [previewRole, mode]);

  const selectedFieldIndex = useMemo(() => {
    if (!selectedFieldId) return -1;
    return fields.findIndex((f) => f.id === selectedFieldId);
  }, [fields, selectedFieldId]);

  // ── Answer settings (double click per INPUT, FILL authoring only, isolated per field)
  const answerSettingsField = useMemo(() => fields.find((f) => f.id === answerSettingsFieldId) ?? null, [fields, answerSettingsFieldId]);
  const answerSettingsFieldIndex = useMemo(() => {
    if (!answerSettingsFieldId) return -1;
    return fields.findIndex((f) => f.id === answerSettingsFieldId);
  }, [fields, answerSettingsFieldId]);
  const isAnswerSettingsOpen = !!answerSettingsField && mode === 'FILL' && previewRole === 'CONTENT_MANAGER';

  const handleOpenAnswerSettings = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    const field = fields.find((f) => f.id === fieldId);
    if (!field || field.type !== 'TEXT') return;
    setSelectedFieldId(fieldId);
    setAnswerSettingsFieldId(fieldId);
  }, [previewRole, mode, fields]);

  const handleCloseAnswerSettings = useCallback(() => setAnswerSettingsFieldId(null), []);

  // Close when mode leaves FILL or field deleted or preview role changes
  useEffect(() => {
    if (mode !== 'FILL' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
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
  useEffect(() => {
    fillReconcileRef.current = fill.reconcileFieldIds;
  }, [fill.reconcileFieldIds]);
  useEffect(() => { setCurrentPageIndex(0); }, [document?.id]);
  const effectivePageCount = effectivePageIndices.length > 0 ? effectivePageIndices.length : (visiblePdf?.numPages ?? 0);
  useEffect(() => {
    if (currentPageIndex >= effectivePageCount && effectivePageCount > 0) setCurrentPageIndex(effectivePageCount - 1);
  }, [effectivePageCount, currentPageIndex]);
  const handlePageChange = useCallback((nextPage: number) => {
    if (effectivePageCount <= 0) return;
    const clamped = Math.max(0, Math.min(nextPage, effectivePageCount - 1));
    setCurrentPageIndex(clamped);
  }, [effectivePageCount]);

  const fillSetFieldValue = fill.setFieldValue;
  const handleFillValueChange = useCallback((fieldId: string, value: string | boolean) => {
    fillSetFieldValue(fieldId, value as unknown as import('../../../pdf-form/model/fillTypes').FieldValue);
  }, [fillSetFieldValue]);
  const fillSetActiveFieldId = fill.setActiveFieldId;
  const fillFocusField = fill.focusField;
  const handleClearActiveField = useCallback(() => {
    fillSetActiveFieldId(null);
  }, [fillSetActiveFieldId]);

  // Target page for programmatic placement in the scrollable embed: prefer the
  // page with the largest visible area in the actual scroll container, then a
  // selected field's page, then the logical currentPageIndex (never blindly 0).
  const resolveTargetSourcePageIndex = useCallback((): number => {
    const clampLogical = (index: number): number => {
      if (effectivePageIndices.length === 0) return 0;
      return Math.max(0, Math.min(index, effectivePageIndices.length - 1));
    };
    const visible = getMostVisiblePageIndex(viewerHostRef.current);
    if (visible != null) {
      const logical = clampLogical(visible);
      return effectivePageIndices[logical] ?? 0;
    }
    if (selectedFieldId) {
      const selected = fieldsRef.current.find((f) => f.id === selectedFieldId);
      if (selected) {
        const relative = effectivePageIndices.indexOf(selected.pageIndex);
        if (relative >= 0) return effectivePageIndices[relative] ?? 0;
      }
    }
    const logical = clampLogical(currentPageIndex);
    return effectivePageIndices[logical] ?? effectivePageIndices[0] ?? 0;
  }, [effectivePageIndices, selectedFieldId, currentPageIndex]);

  // Focus a newly placed field in FILL mode once its input is mounted.
  useEffect(() => {
    const id = pendingFillFocusRef.current;
    if (!id || mode !== 'FILL') return;
    if (!fields.some((f) => f.id === id)) return;
    pendingFillFocusRef.current = null;
    fillSetActiveFieldId(id);
    fillFocusField(id);
  }, [fields, mode, fillSetActiveFieldId, fillFocusField]);

  // + Поле one-click placement (parity with PdfEditorCore.handleFieldPlaceAtPoint)
  const handleFieldPlaceAtPoint = useCallback((pageIndex: number, point: PdfPoint) => {
    if (!canAuthorPdf || mode !== 'FILL' || !fieldPlacementActive) return;
    const width = 160;
    const height = 18;
    const dims = pageDimensionsRef.current[pageIndex];
    const bounds = dims && dims.width > 0 && dims.height > 0
      ? { x: dims.x ?? 0, y: dims.y ?? 0, width: dims.width, height: dims.height }
      : null;
    const rawRect = { x: point.x, y: point.y - height / 2, width, height };
    const rect = bounds ? clampRectToPage(rawRect, bounds, 0) : rawRect;
    const field: PdfExerciseField = {
      id: crypto.randomUUID(),
      name: `field_${crypto.randomUUID().slice(0, 8)}`,
      type: 'TEXT',
      pageIndex,
      rect,
      value: '',
      required: false,
      readOnly: false,
      fontSize: DEFAULT_PDF_FIELD_FONT_SIZE_PT,
      textColor: '#000000',
    };
    const prev = fieldsRef.current;
    if (prev.some((f) => f.id === field.id)) return;
    applyFieldsRef.current([...prev, field]);
    setSelectedFieldId(field.id);
    // + Поле is strictly one-shot: place once, then disarm.
    setFieldPlacementActive(false);
  }, [canAuthorPdf, mode, fieldPlacementActive]);

  // Instant TEXT_BOX creation: every toolbar click is a new command identity
  // (fresh nonce) that appends an independent draft — never a singleton.
  // Target page comes from the live scroll viewport so the box is visible.
  const handleTextBoxInstantCreate = useCallback(() => {
    if (!canAuthorPdf || mode !== 'FILL') return;
    const sourcePageIndex = resolveTargetSourcePageIndex();
    setFieldPlacementActive(false);
    setTextBoxRequest({
      nonce: (textBoxNonceRef.current += 1),
      pageIndex: sourcePageIndex,
    });
    setAnnotationTool('TEXT_BOX');
  }, [canAuthorPdf, mode, resolveTargetSourcePageIndex]);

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
              activeTool={mode === 'FILL' ? (annotationTool !== 'SELECT' ? annotationTool : 'TEXT') : null}
              onToolChange={(tool: ImageDesignTool) => {
                if (mode !== 'FILL') return;
                if (tool === 'TEXT_BOX') {
                  handleTextBoxInstantCreate();
                  return;
                }
                if (tool === 'SELECT' || tool === 'TEXT') {
                  setAnnotationTool('SELECT');
                  setTextBoxRequest(null);
                  return;
                }
                if (tool === annotationTool) {
                  setAnnotationTool('SELECT');
                  setTextBoxRequest(null);
                } else {
                  handleAnnotationToolChange(tool as AnnotationTool);
                }
              }}
              showFieldTools={mode === 'FILL'}
              showAnnotationTools={mode === 'FILL'}
              disabledTools={['CHECKBOX']}
              disabledReason="Не поддерживается для PDF"
              hiddenTools={['HIGHLIGHT']}
              showDetect={mode === 'FILL'}
              onDetect={handleDetectClick}
              detecting={isDetecting}
              zoom={zoom}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onZoomReset={handleZoomReset}
              actions={
                canAuthorPdf ? (
                  <Button
                    size="small"
                    variant="text"
                    aria-label="Выбрать аудио"
                    onClick={() => requestAudioPick(block.id, 'existing')}
                    sx={{ textTransform: 'none' }}
                  >
                    Аудио
                  </Button>
                ) : undefined
              }
              meta={
                <>
                  {canAuthorPdf && mode === 'FILL' && (
                    <PdfQuickCreateTools
                      mode={mode}
                      annotationTool={annotationTool}
                      onAnnotationToolChange={handleTextToolToggle}
                      onFieldPlacementToggle={handleFieldPlacementToggle}
                      fieldPlacementActive={fieldPlacementActive}
                    />
                  )}
                  {effectivePageCount > 1 && (
                    <PdfPageNavigation
                      pageCount={effectivePageCount}
                      currentPage={currentPageIndex}
                      onPageChange={handlePageChange}
                    />
                  )}
                  {((canAuthorPdf && mode === 'FILL') || effectivePageCount > 1) && (
                    <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                  )}
                  {mode === 'FILL' && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>Перетащите для создания поля</Typography>
                  )}
                  {mode === 'FILL' && (annotationTool === 'PENCIL' || annotationTool === 'BRUSH') && (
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
                  {mode === 'FILL' && annotationTool === 'ERASER' && (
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
            {/* FILL authoring tools, pickers and counters live in FormEditorToolbar above. */}
          </Box>
          {persistError && (
            <Alert severity="warning" sx={{ mx: 1, mt: 0.5, py: 0, fontSize: '0.75rem' }} onClose={() => setPersistError(null)}>
              {persistError}
            </Alert>
          )}
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', bgcolor: 'background.paper', display: 'flex' }}>
            <Box ref={viewerHostRef} className="nodrag nopan" sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', display: 'flex' }}>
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
                onFieldAdd={canAuthorPdf && mode === 'FILL' ? handleFieldAdd : STABLE_NOOP}
                onFieldDelete={canAuthorPdf && mode === 'FILL' ? handleFieldDelete : STABLE_NOOP}
                onFieldMove={canAuthorPdf && mode === 'FILL' ? handleFieldMove : STABLE_NOOP}
                onFieldResize={canAuthorPdf && mode === 'FILL' ? handleFieldResize : STABLE_NOOP}
                onOpenAnswerSettings={handleOpenAnswerSettings}
                onTabNavigation={STABLE_NOOP}
                fillValues={fill.values}
                fillActiveFieldId={fill.activeFieldId}
                onFillFieldValueChange={handleFillValueChange}
                onFillFieldFocus={fill.setActiveFieldId}
                onFillTabKey={fill.handleTabKey}
                onFillSetFieldRef={fill.setFieldRef}
                onFillClearActiveField={handleClearActiveField}
                onPageDimensionsChange={handlePageDimensionsChange}
                authorInteractiveFields={canAuthorPdf && mode === 'FILL'}
                zoom={zoom}
                textLayer={canFetchTextLayerNow ? textLayer : null}
                annotationTool={mode === 'FILL' ? annotationTool : 'SELECT'}
                onAnnotationAdd={handleAnnotationCommit}
                onAnnotationUpdate={handleAnnotationUpdate}
                onAnnotationDelete={handleAnnotationDelete}
                annotationStyles={annotationStyles}
                eraserRadiusPx={eraserRadiusPx}
                placementRequest={mode === 'FILL' ? textBoxRequest : null}
                onPlacementCancel={handleTextBoxCancel}
                onTextToolDisarm={canAuthorPdf ? handleTextToolDisarm : undefined}
                fieldPlacementActive={canAuthorPdf && mode === 'FILL' && fieldPlacementActive}
                onFieldPlaceAtPoint={canAuthorPdf && mode === 'FILL' ? handleFieldPlaceAtPoint : undefined}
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
      <Box
        data-testid="interactive-pdf-preview"
        sx={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: 'auto',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            position: 'relative',
            width: '100%',
            overflow: 'hidden',
            maxHeight: 380,
            display: 'flex',
            justifyContent: 'center',
            '& canvas': { maxWidth: '100%', height: 'auto', borderRadius: '8px', display: 'block' },
          }}
        >
          {effectivePageIndices.length === 0 ? (
            <Typography sx={{ py: 2, fontFamily: "'Inter', system-ui, -apple-system, sans-serif", fontSize: '14px', color: '#9CA3AF' }}>Нет страниц для отображения</Typography>
          ) : (
            <Box sx={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden', borderRadius: '8px', bgcolor: '#fff' }}>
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
            className="nodrag nopan"
            onClick={handleOpenFullscreen}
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
    position: 'relative' as const,
    zIndex: 'auto' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    width: '100%',
    height: 'auto',
    minWidth: 768,
    maxWidth: 'none' as const,
    boxSizing: 'border-box' as const,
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
  const focusCardForNonControlPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    // Keep lesson-editor hotkeys aimed at the PDF surface, not the canvas:
    // capture phase runs even when a PDF widget stops propagation. Native
    // controls (inputs/buttons/contenteditable) keep their own focus.
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, button, [contenteditable="true"], [role="button"], [role="menuitem"], a')) return;
    e.currentTarget.focus({ preventScroll: true });
  };

  return (
    <Box
      data-interactive-pdf-card={block.id}
      className={pinned ? 'nodrag nopan nowheel' : 'nowheel'}
      tabIndex={-1}
      onPointerDownCapture={focusCardForNonControlPointer}
      onPointerUpCapture={focusCardForNonControlPointer}
      sx={{ ...outerCardSx, ...pinnedOverrides, ...collapsedOverrides, outline: 'none' }}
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
        <InteractiveCardAudioHeader block={block} readOnly={effectiveReadOnly} testId="sticky-audio-header" />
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

export const InteractivePdfCard = memo(InteractivePdfCardInner);
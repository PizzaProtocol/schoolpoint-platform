import { useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Typography, CircularProgress, Alert, Button, Skeleton, Divider, Tooltip, ToggleButton, ToggleButtonGroup, Chip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PushPinIcon from '@mui/icons-material/PushPin';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '@mui/material';
import type { QuestionReferenceBlock } from '../../model/types';
import { ImageViewer } from '../../../pdf-form/components/ImageViewer';
import type { TextBoxPlacementRequest } from '../../../pdf-form/components/PdfTextAnnotationLayer';
import { FormEditorToolbar } from './FormEditorToolbar';
import { InteractiveCardAudioHeader } from './InteractiveCardAudioHeader';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { requestAudioPick } from '../../../../shared/editor/audioPickRequest';
import { useEditorHistory } from '../../../pdf-form/hooks/useEditorHistory';
import type { EditorDocumentSnapshot } from '../../../pdf-form/hooks/useEditorHistory';
import type { ImageDesignTool } from './ImageDesignToolbar';
import {
  detectFieldsFromImageBytes,
  clampImageRect,
  sanitizeImageDetectedFields,
} from '../../../pdf-form/api/detectorClient';
import { detectFallbackImageFieldsFromBytes } from '../../../pdf-form/api/fallbackImageLineDetector';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';
import type { TextLayerResponse } from '../../../pdf-form/api/textLayerClient';
import { usePdfTextSelection } from '../../../pdf-form/hooks/usePdfTextSelection';
import { usePdfSearch } from '../../../pdf-form/hooks/usePdfSearch';
import { PdfTextSelectionActions } from '../../../pdf-form/components/PdfTextSelectionActions';
import { PdfSearchPanel, PdfSearchTrigger } from '../../../pdf-form/components/PdfSearchPanel';
import { usePdfExerciseDocuments, pdfDocumentKeys } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import type { EditorMode, PdfExerciseField } from '../../../pdf-form/model/types';
import { usePdfFormFill } from '../../../pdf-form/hooks/usePdfFormFill';
import { PdfFieldAnswersSidebar } from './PdfFieldAnswersSidebar';
import type { PdfPreviewRole } from './InteractivePdfCard';
import { arePdfFieldsSemanticallyEqual } from '../../../pdf-form/model/arePdfFieldsEqual';
import {
  buildAnnotationSaveDtos,
  buildFieldSaveDtos,
  buildIdReconciliationMap,
  remapAnnotationIdsInPlace,
  remapFieldIdsInPlace,
  serverIdSetFromResponse,
} from '../../../pdf-form/model/pdfFieldMapper';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from '../../../pdf-form/model/annotationTypes';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { dtoFieldTypeToFormType } from '../../../pdf-form/model/pdfFieldDisplay';
import { normalizeTrueFalse } from '../../../pdf-form/model/trueFalse';
import {
  DEFAULT_ANNOTATION_STYLES,
  ANNOTATION_COLORS,
  ANNOTATION_DEFAULTS,
  ANNOTATION_WIDTH_PRESETS,
  ERASER_SIZE_PRESETS,
  isValidPdfAnnotation,
} from '../../../pdf-form/model/annotationTypes';
import { withTextBoxColor, withTextBoxFontSize } from '../../../pdf-form/model/textBoxLogic';
import { TextBoxStyleControls } from '../../../pdf-form/components/TextBoxStyleControls';
import { getPdfSaveErrorMessage } from '../../../pdf-form/model/pdfSaveErrors';
import { readImageDimensionsFromBytes } from '../../../pdf-form/model/imageDimensions';

interface InteractiveImageCardProps {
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
  /** Lesson editor read-only flag: audio is playback-only, no edit affordances. */
  readOnly?: boolean;
}

// Local copies of the InteractivePdfCard mappers (Phase 9 M3):
// shared field/answer semantics, zero changes to the PDF card.
export function parseCorrectAnswers(raw?: string | null): string[] | undefined {  if (raw == null || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // fall through to single value
    }
  }
  return [trimmed];
}

export function toImageFields(dtoFields: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseFieldDto[]): PdfExerciseField[] {
  return dtoFields.map((f) => {
    const type = dtoFieldTypeToFormType(f.fieldType);
    const rawValue = f.value ?? null;
    const value: string | boolean = rawValue == null
      ? ''
      : type === 'CHECKBOX'
        ? rawValue === 'true'
        : type === 'TRUE_FALSE'
          ? (normalizeTrueFalse(rawValue) ?? '')
          : rawValue;
    return {
      id: f.id,
      name: f.name,
      type,
      pageIndex: 0,
      rect: { x: f.x, y: f.y, width: f.width, height: f.height },
      value,
      required: f.required,
      readOnly: f.readOnly,
      fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
      textColor: f.textColor ?? '#000000',
      correctAnswers: parseCorrectAnswers(f.correctAnswers ?? null),
      caseSensitive: f.caseSensitive ?? false,
      exactMatch: f.exactMatch ?? false,
    };
  });
}

export function toImageAnnotations(dtoAnns: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto[]): PdfAnnotation[] {
  if (!dtoAnns || dtoAnns.length === 0) return [];
  const result: PdfAnnotation[] = [];
  for (const a of dtoAnns) {
    try {
      const points = a.points ? (JSON.parse(a.points) as PdfAnnotation['points']) : undefined;
      const rects = a.rects ? (JSON.parse(a.rects) as PdfAnnotation['rects']) : undefined;
      result.push({
        id: a.id,
        pageIndex: 0,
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

export function annotationToDto(a: PdfAnnotation, sortOrder: number): import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto {
  return {
    id: a.id,
    pageIndex: 0,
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
const EMPTY_FIELDS: PdfExerciseField[] = [];

/**
 * Sniff an image extension from magic bytes (Phase 9 M3.5, detector filename).
 * Mirrors the backend FileTypePolicy signatures for PNG/JPEG/WebP.
 */
export function imageExtensionForBytes(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpg';
  }
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function InteractiveImageCard({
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
}: InteractiveImageCardProps): ReactNode {
  const theme = useTheme();
  const lessonEditorCtx = useContext(LessonEditorContext);
  const effectiveReadOnly = readOnly || lessonEditorCtx?.readOnly === true;
  const canEditAudio = !effectiveReadOnly && lessonEditorCtx != null;
  const [zoom, setZoom] = useState(1);
  const handleZoomIn = useCallback(() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10)), []);
  const handleZoomOut = useCallback(() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10)), []);
  const handleZoomReset = useCallback(() => setZoom(1), []);

  const { data: documents, isLoading: docsLoading, error: docsError } = usePdfExerciseDocuments(exerciseId ?? null);

  const document = useMemo(
    () => documents?.find((d) => d.questionId === block.data.questionId && d.sourceType === 'IMAGE') ?? null,
    [documents, block.data.questionId],
  );

  const documentVersionRef = useRef<number>(0);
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
    if (document) documentVersionRef.current = document.version ?? 0;
  }, [document]);

  const {
    data: arrayBuffer,
    isLoading: fileLoading,
    error: fileError,
    refetch: refetchFile,
    isFetching: fileFetching,
  } = useQuery({
    queryKey: ['image-file', exerciseId, document?.id],
    queryFn: () => pdfExerciseDocumentApi.downloadFile(exerciseId!, document!.id),
    enabled: !!exerciseId && !!document?.id,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // Object URL for the downloaded bytes (images need no pdfjs pipeline).
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!arrayBuffer) {
      setImageUrl(null);
      return;
    }
    const unknownBuf = arrayBuffer as unknown;
    let bytes: ArrayBuffer;
    if (unknownBuf instanceof ArrayBuffer) bytes = unknownBuf;
    else if (unknownBuf instanceof Uint8Array) bytes = (unknownBuf as Uint8Array).buffer as ArrayBuffer;
    else if (unknownBuf instanceof Blob) {
      let cancelled = false;
      void (unknownBuf as Blob).arrayBuffer().then((ab) => {
        if (cancelled) return;
        const url = URL.createObjectURL(new Blob([ab]));
        setImageUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      });
      return () => {
        cancelled = true;
      };
    } else bytes = arrayBuffer as unknown as ArrayBuffer;
    const url = URL.createObjectURL(new Blob([bytes]));
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [arrayBuffer]);

  // ── OCR text layer (single source of truth: /api/detect-text, image pixels top-left) ──
  const {
    data: textLayer,
    error: textError,
    refetch: refetchTextLayer,
    isFetching: textFetching,
  } = useQuery<TextLayerResponse | null>({
    queryKey: ['image-text-layer', exerciseId, document?.id],
    queryFn: async ({ signal }) => {
      if (!arrayBuffer || !document?.id) return null;
      const unknownBuf = arrayBuffer as unknown;
      const bytes = unknownBuf instanceof ArrayBuffer
        ? new Uint8Array(unknownBuf)
        : unknownBuf instanceof Uint8Array
          ? unknownBuf as Uint8Array
          : new Uint8Array(await (unknownBuf as Blob).arrayBuffer());
      const ext = imageExtensionForBytes(bytes) ?? 'png';
      return fetchTextLayer(bytes, `image.${ext}`, { signal });
    },
    enabled: !!exerciseId && !!document?.id && !!arrayBuffer,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const textLayerPage = useMemo(
    () => textLayer?.pages.find((p) => p.pageIndex === 0) ?? null,
    [textLayer],
  );
  const textPages = useMemo(() => (textLayerPage ? [textLayerPage] : []), [textLayerPage]);

  // Scope text selection to this card: two images on one lesson never claim each other's ranges.
  const textScopeRef = useRef<HTMLDivElement>(null);
  const { selection, clearSelection } = usePdfTextSelection(textPages, textScopeRef);

  // Reuse the PDF search engine and panel: single-page image, active line highlight.
  const {
    query: searchQuery,
    setQuery: setSearchQuery,
    currentIndex: searchCurrentIndex,
    setCurrentIndex: setSearchCurrentIndex,
    activeResult: searchActiveResult,
    resultCount: searchResultCount,
    open: searchOpen,
    setOpen: setSearchOpen,
    nextResult: searchNextResult,
    previousResult: searchPreviousResult,
    clearSearch,
  } = usePdfSearch(textLayer ?? null);

  const handleCopySelection = useCallback(() => {
    const text = selection?.text;
    if (text) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    clearSelection();
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
  }, [selection, clearSelection]);

  const handleSearchSelection = useCallback((query: string) => {
    setSearchCurrentIndex(0);
    setSearchQuery(query);
    setSearchOpen(true);
    clearSelection();
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
  }, [setSearchCurrentIndex, setSearchQuery, setSearchOpen, clearSelection]);

  const handleSearchQueryChange = useCallback((query: string) => {
    setSearchCurrentIndex(0);
    setSearchQuery(query);
  }, [setSearchCurrentIndex, setSearchQuery]);

  const handleCloseSelection = useCallback(() => {
    clearSelection();
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
  }, [clearSelection]);

  const searchHighlights = useMemo<PdfAnnotation[]>(() => {
    if (!searchOpen || !searchActiveResult) return [];
    return [
      {
        id: `search-0-${searchActiveResult.lineIndex}`,
        pageIndex: 0,
        type: 'HIGHLIGHT',
        color: ANNOTATION_DEFAULTS.HIGHLIGHT.color,
        opacity: ANNOTATION_DEFAULTS.HIGHLIGHT.opacity,
        rects: [{ ...searchActiveResult.lineBbox }],
        sortOrder: -1,
        createdAt: 0,
      },
    ];
  }, [searchOpen, searchActiveResult]);

  const [searchAnchorEl, setSearchAnchorEl] = useState<HTMLElement | null>(null);
  const setSearchAnchorRef = useCallback((el: HTMLSpanElement | null) => {
    if (el) setSearchAnchorEl(el);
  }, []);

  const baseFields = useMemo(() => (document ? toImageFields(document.fields) : EMPTY_FIELDS), [document]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [localFields, setLocalFields] = useState<PdfExerciseField[]>(() => baseFields);
  const queryClient = useQueryClient();
  const [persistError, setPersistError] = useState<string | null>(null);

  // Ref mirrors for history commits (same pattern as the composers).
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
  const historyTransformRef = useRef<(transform: (doc: EditorDocumentSnapshot) => EditorDocumentSnapshot) => void>(() => {});
  const fillReconcileRef = useRef<(map: Record<string, string>) => void>(() => {});
  // Server-known ids for outbound diff-upsert payloads (new rows travel as
  // id:null + clientKey and are reconciled back to server UUIDs on response).
  const knownServerFieldIdsRef = useRef<Set<string>>(new Set());
  const knownServerAnnotationIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setLocalFields(baseFields);
    setSelectedFieldId(null);
    // History reset lives in the annotations identity effect below (same
    // commit, so a document switch resets exactly once with fresh slices).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

  useEffect(() => {
    if (!document) {
      knownServerFieldIdsRef.current = new Set();
      knownServerAnnotationIdsRef.current = new Set();
      return;
    }
    knownServerFieldIdsRef.current = new Set((document.fields ?? []).map((f) => f.id));
    knownServerAnnotationIdsRef.current = new Set((document.annotations ?? []).map((a) => a.id));
  }, [document]);

  // Adopt the server fields snapshot only when it is a NEW snapshot (initial
  // load / refetch / external edit). Local add/delete/replace commits keep
  // baseFields identity stable, so they must never be reverted to the stale
  // server list (same contract as InteractivePdfCard).
  const adoptedBaseFieldsRef = useRef<PdfExerciseField[] | null>(null);
  useEffect(() => {
    if (!document) return;
    if (adoptedBaseFieldsRef.current === baseFields) return;
    adoptedBaseFieldsRef.current = baseFields;
    if (arePdfFieldsSemanticallyEqual(fieldsRef.current, baseFields)) return;
    fieldsRef.current = baseFields;
    setLocalFields(baseFields);
    setSelectedFieldId((prev) => (prev && baseFields.some((f) => f.id === prev) ? prev : null));
  }, [baseFields, document]);

  const fields = localFields;

  // Write-through cache sync: keeps the document list/detail query in step
  // with the reconciled server snapshot without waiting for a refetch.
  const updateCachedDocument = useCallback((docId: string, patch: Partial<import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseDocumentDto>) => {
    queryClient.setQueryData<import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseDocumentDto[]>(
      pdfDocumentKeys.list(exerciseId),
      (old) => {
        if (!old) return old;
        let changed = false;
        const next = old.map((d) => {
          if (d.id !== docId) return d;
          changed = true;
          return { ...d, ...patch };
        });
        return changed ? next : old;
      },
    );
    queryClient.setQueryData<import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseDocumentDto>(
      pdfDocumentKeys.detail(exerciseId, docId),
      (old) => (old ? { ...old, ...patch } : old),
    );
  }, [queryClient, exerciseId]);

  // ── Annotations (same model/table as PDF; image px top-left via viewer adapter) ──
  const baseAnnotations = useMemo(() => (document ? toImageAnnotations(document.annotations ?? []) : []), [document]);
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
  // (fresh nonce) that directly commits an independent box (no canvas click,
  // no pending input). The tool stays armed like PENCIL/BRUSH (mirrors
  // InteractivePdfCard): commit/cancel only clear the transient request, so
  // committed boxes stay selectable/movable/resizable/editable and repeated
  // Тт clicks keep working. Disarm happens on explicit tool switch or mode
  // change.
  const [textBoxRequest, setTextBoxRequest] = useState<TextBoxPlacementRequest | null>(null);
  const textBoxNonceRef = useRef(0);
  // Selected TEXT_BOX mirrored from the annotation layer: the toolbar shows
  // its font size/color and edits apply to it (dual-write with the tool
  // style, mirrors PdfFormEditor/InteractivePdfFullscreenEditor).
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(null);
  const [designTool, setDesignTool] = useState<'SELECT' | 'TEXT' | 'CHECKBOX'>('SELECT');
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
    setSelectedTextBoxId(null);
    historyResetRef.current({ fields: baseFields, annotations: baseAnnotations });
  }, [document?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!document) return;
    if (baseAnnotations === adoptedBaseAnnotations) return;
    setAdoptedBaseAnnotations(baseAnnotations);
    setLocalAnnotations(baseAnnotations);
  }, [baseAnnotations, adoptedBaseAnnotations, document]);

  const annotations = localAnnotations;

  // ── Mode (VIEW|FILL|DESIGN) — UI state, not persisted ──
  const [mode, setMode] = useState<EditorMode>('VIEW');
  const handleModeChange = useCallback((m: EditorMode) => {
    setMode(m);
    setSelectedTextBoxId(null);
    setTextBoxRequest(null);
    // Authoring lives in FILL; leaving it (esp. entering DESIGN) resets tools.
    if (m !== 'FILL' && (annotationTool === 'PENCIL' || annotationTool === 'BRUSH' || annotationTool === 'ERASER' || annotationTool === 'TEXT_BOX')) {
      setAnnotationTool('SELECT');
    }
    if (m === 'VIEW') {
      clearSelection();
      clearSearch();
    }
  }, [annotationTool, clearSelection, clearSearch]);

  // ── Preview Role — local simulation, mirrors InteractivePdfCard ──
  const [previewRole, setPreviewRole] = useState<PdfPreviewRole>('CONTENT_MANAGER');
  const isAuthoringMode = mode === 'FILL' && previewRole === 'CONTENT_MANAGER';
  const [roleTransients, setRoleTransients] = useState<Record<Exclude<PdfPreviewRole, 'CONTENT_MANAGER'>, PdfAnnotation[]>>({ STUDENT: [], TEACHER: [] });
  const transientAnnotations = useMemo(
    () => (previewRole === 'STUDENT' ? roleTransients.STUDENT : previewRole === 'TEACHER' ? roleTransients.TEACHER : []),
    [previewRole, roleTransients],
  );
  const handlePreviewRoleChange = useCallback((newRole: PdfPreviewRole) => {
    setPreviewRole(newRole);
    if (newRole !== 'CONTENT_MANAGER') {
      if (mode === 'DESIGN') setMode('FILL');
      setAnnotationTool('SELECT');
      setDesignTool('SELECT');
      setTextBoxRequest(null);
      clearSelection();
      clearSearch();
    }
  }, [mode, clearSelection, clearSearch]);

  // ── Field tool (Phase 9 M3.5): SELECT disables creation.
  // Mutually exclusive with annotationTool (see handlers below).
  const handleDesignToolChange = useCallback((tool: 'SELECT' | 'TEXT' | 'CHECKBOX') => {
    if (!isAuthoringMode) return;
    setDesignTool(tool);
    setAnnotationTool('SELECT');
    setTextBoxRequest(null);
  }, [isAuthoringMode]);

  const annotationPersistTimeoutRef = useRef<number | null>(null);
  const pendingAnnotationsRef = useRef<PdfAnnotation[] | null>(null);
  const annotationsPersistInFlightRef = useRef(false);
  const annotationsPersistDirtyRef = useRef(false);
  const annotationsPersistFlushRef = useRef<() => void>(() => {});

  const flushPersistAnnotations = useCallback(async () => {
    if (previewRole !== 'CONTENT_MANAGER') return;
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
      const dtos = buildAnnotationSaveDtos(nextAnns, knownServerAnnotationIdsRef.current);
      const { annotations: saved, version } = await enqueuePersist(() =>
        pdfExerciseDocumentApi.replaceAnnotations(
          exerciseId, document.id, dtos, documentVersionRef.current,
        ),
      );
      if (version != null) documentVersionRef.current = version;
      const savedAnnotations = Array.isArray(saved) ? saved : [];
      if (savedAnnotations.length === dtos.length) {
        const annotationIdMap = buildIdReconciliationMap(dtos, savedAnnotations);
        knownServerAnnotationIdsRef.current = serverIdSetFromResponse(savedAnnotations);
        if (Object.keys(annotationIdMap).length > 0) {
          const mapped = remapAnnotationIdsInPlace(annotationsRef.current, annotationIdMap);
          annotationsRef.current = mapped;
          setLocalAnnotations(mapped);
          if (pendingAnnotationsRef.current) {
            pendingAnnotationsRef.current = remapAnnotationIdsInPlace(pendingAnnotationsRef.current, annotationIdMap);
          }
          setSelectedTextBoxId((prev) => (prev ? (annotationIdMap[prev] ?? prev) : prev));
          historyTransformRef.current((snapshot) => ({
            fields: snapshot.fields,
            annotations: remapAnnotationIdsInPlace(snapshot.annotations, annotationIdMap),
          }));
        }
        if (pendingAnnotationsRef.current == null) {
          updateCachedDocument(document.id, {
            annotations: savedAnnotations,
            ...(version != null ? { version } : {}),
          });
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
        }
      }
      setPersistError(null);
    } catch (err) {
      setPersistError(getPdfSaveErrorMessage(err, 'Ошибка сохранения аннотаций'));
    } finally {
      annotationsPersistInFlightRef.current = false;
      if (pendingAnnotationsRef.current || annotationsPersistDirtyRef.current) {
        annotationsPersistDirtyRef.current = false;
        annotationsPersistFlushRef.current();
      }
    }
  }, [document, exerciseId, queryClient, previewRole, enqueuePersist, updateCachedDocument]);

  useEffect(() => {
    annotationsPersistFlushRef.current = () => { void flushPersistAnnotations(); };
  }, [flushPersistAnnotations]);

  const schedulePersistAnnotations = useCallback((nextAnns: PdfAnnotation[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return;
    if (!document?.id || !exerciseId) return;
    pendingAnnotationsRef.current = nextAnns;
    if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current);
    annotationPersistTimeoutRef.current = window.setTimeout(() => {
      annotationPersistTimeoutRef.current = null;
      annotationsPersistFlushRef.current();
    }, 450);
  }, [document, exerciseId, previewRole]);

  useEffect(() => () => {
    if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current);
  }, []);

  const displayedAnnotations = useMemo(() => {
    if (previewRole === 'CONTENT_MANAGER') return localAnnotations;
    return [...localAnnotations, ...transientAnnotations].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  }, [previewRole, localAnnotations, transientAnnotations]);

  const handleAnnotationAdd = useCallback((ann: PdfAnnotation) => {
    // Authored annotations live in FILL only (DESIGN/VIEW are non-authoring).
    if (mode !== 'FILL') return;
    if (previewRole === 'CONTENT_MANAGER') {
      const prev = annotationsRef.current;
      if (prev.some((a) => a.id === ann.id)) return;
      applyAnnotationsRef.current([...prev, ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id)));
    } else {
      setRoleTransients((prev) => ({
        ...prev,
        [previewRole]: [...prev[previewRole as Exclude<PdfPreviewRole, 'CONTENT_MANAGER'>], ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id)),
      }));
    }
  }, [mode, previewRole]);

  const handleAnnotationDelete = useCallback((annId: string) => {
    if (mode !== 'FILL') return;
    setSelectedTextBoxId((prev) => (prev === annId ? null : prev));
    if (previewRole === 'CONTENT_MANAGER') {
      const prev = annotationsRef.current;
      if (!prev.some((a) => a.id === annId)) return;
      applyAnnotationsRef.current(prev.filter((a) => a.id !== annId));
    } else {
      setRoleTransients((prev) => {
        const key = previewRole as Exclude<PdfPreviewRole, 'CONTENT_MANAGER'>;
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
        const key = previewRole as Exclude<PdfPreviewRole, 'CONTENT_MANAGER'>;
        const cur = prev[key];
        if (!cur.some((a) => a.id === updated.id)) return prev;
        return { ...prev, [key]: cur.map((a) => (a.id === updated.id ? { ...updated } : a)) };
      });
    }
  }, [mode, previewRole]);

  const handleAnnotationToolChange = useCallback((tool: AnnotationTool) => {
    // Drawing tools live in FILL only (DESIGN/VIEW are non-authoring).
    if (!isAuthoringMode) return;
    if (tool === 'HIGHLIGHT' && mode !== 'FILL') return;
    if ((tool === 'PENCIL' || tool === 'BRUSH' || tool === 'ERASER' || tool === 'TEXT_BOX') && mode !== 'FILL') return;
    setAnnotationTool((prev) => (prev === tool ? 'SELECT' : tool));
    // Mutually exclusive with the field creation tool.
    setDesignTool('SELECT');
    setTextBoxRequest(null);
  }, [isAuthoringMode, mode]);

  // Instant TEXT_BOX creation: every toolbar click is a new command identity
  // (fresh nonce) that appends an independent draft. The layer derives
  // center + cascade placement from its own live viewport. Transiently arms
  // the tool so the text layer mounts; commit/cancel disarm it again.
  const handleTextBoxInstantCreate = useCallback(() => {
    if (!isAuthoringMode) return;
    const w = document?.imageWidth ?? 0;
    const h = document?.imageHeight ?? 0;
    if (!w || !h) return;
    if (previewRole !== 'CONTENT_MANAGER') return;
    setTextBoxRequest({
      nonce: (textBoxNonceRef.current += 1),
    });
    setAnnotationTool('TEXT_BOX');
    setDesignTool('SELECT');
  }, [document, previewRole, isAuthoringMode]);

  // TEXT_BOX commits keep the tool armed (mirror InteractivePdfCard):
  // only the transient request is cleared, committed boxes stay interactive.
  const handleAnnotationCommit = useCallback((ann: PdfAnnotation) => {
    handleAnnotationAdd(ann);
    if (ann.type === 'TEXT_BOX') {
      setTextBoxRequest(null);
    }
  }, [handleAnnotationAdd]);

  // Last-draft Escape clears the transient request but keeps the tool armed
  // (like PENCIL/BRUSH): existing boxes stay movable/resizable/editable
  // without spawning a replacement draft.
  const handleTextBoxCancel = useCallback(() => {
    setTextBoxRequest(null);
  }, []);

  const handleTextBoxSelectionChange = useCallback((annotationId: string | null) => {
    setSelectedTextBoxId(annotationId);
  }, []);

  const selectedTextBox = useMemo(
    () => annotations.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX') ?? null,
    [annotations, selectedTextBoxId],
  );
  const effectiveTextBoxFontSize = selectedTextBox?.fontSize ?? annotationStyles.TEXT_BOX.width;
  const effectiveTextBoxColor = selectedTextBox?.color ?? annotationStyles.TEXT_BOX.color;

  // Dual-write (mirror PdfFormEditor): the value becomes the tool style (new
  // TEXT_BOXes use it) and, when a box is selected, applies to that box
  // immediately via the existing history + replaceAnnotations pipeline.
  const handleTextBoxFontSizeChange = useCallback((fontSize: number) => {
    setAnnotationStyles((prev) => ({
      ...prev,
      TEXT_BOX: { ...prev.TEXT_BOX, width: fontSize },
    }));
    const target = annotationsRef.current.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX');
    if (target) {
      const updated = withTextBoxFontSize(target, fontSize);
      if (updated && updated !== target && isValidPdfAnnotation(updated)) {
        applyAnnotationsRef.current(annotationsRef.current.map((a) => (a.id === updated.id ? { ...updated } : a)));
      }
    }
  }, [selectedTextBoxId]);

  const handleTextBoxColorChange = useCallback((color: string) => {
    setAnnotationStyles((prev) => ({
      ...prev,
      TEXT_BOX: { ...prev.TEXT_BOX, color },
    }));
    const target = annotationsRef.current.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX');
    if (target) {
      const updated = withTextBoxColor(target, color);
      if (updated && updated !== target && isValidPdfAnnotation(updated)) {
        applyAnnotationsRef.current(annotationsRef.current.map((a) => (a.id === updated.id ? { ...updated } : a)));
      }
    }
  }, [selectedTextBoxId]);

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
    if (previewRole !== 'CONTENT_MANAGER') return;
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
      const fieldDtos = buildFieldSaveDtos(nextFields, knownServerFieldIdsRef.current);
      const { fields: saved, version } = await enqueuePersist(() =>
        pdfExerciseDocumentApi.replaceFields(
          exerciseId,
          document.id,
          fieldDtos,
          documentVersionRef.current,
        ),
      );
      if (version != null) documentVersionRef.current = version;
      const savedFields = Array.isArray(saved) ? saved : [];
      if (savedFields.length === fieldDtos.length) {
        const fieldIdMap = buildIdReconciliationMap(fieldDtos, savedFields);
        knownServerFieldIdsRef.current = serverIdSetFromResponse(savedFields);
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
        if (pendingFieldsRef.current == null) {
          updateCachedDocument(document.id, {
            fields: savedFields,
            ...(version != null ? { version } : {}),
          });
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
        }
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
    if (previewRole !== 'CONTENT_MANAGER') return;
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
  const editorHistory = useEditorHistory(
    { fields: [], annotations: [] },
    {
      enabled: mode === 'FILL' && previewRole === 'CONTENT_MANAGER',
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
  const {
    commit: historyCommit,
    undo: historyUndo,
    redo: historyRedo,
    reset: historyResetEntry,
    transformSnapshots: historyTransform,
  } = editorHistory;

  // Reset the history baseline once per document with the freshest snapshot.
  // The earlier [document?.id] effect can run before the ref entry point is
  // published on a synchronously loaded document (cached query), which would
  // otherwise leave Undo falling back to an empty document.
  const historyDocIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const docId = document?.id ?? null;
    if (historyDocIdRef.current === docId) return;
    historyDocIdRef.current = docId;
    if (document) {
      historyResetEntry({ fields: baseFields, annotations: baseAnnotations });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id, baseFields, baseAnnotations, historyResetEntry]);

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
    historyTransformRef.current = historyTransform;
  });

  // ── Automatic field detection (Phase 9 M3.5, FILL authoring only) ──
  // Candidates awaiting explicit confirmation (non-null = dialog open).
  // The user confirms the DETECTION RESULT (count), never a blind pre-run consent.
  const [detectCandidates, setDetectCandidates] = useState<PdfExerciseField[] | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const runDetection = useCallback(async () => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    const docImageWidth = document?.imageWidth ?? 0;
    const docImageHeight = document?.imageHeight ?? 0;
    if (!arrayBuffer || !document?.id) return;
    setIsDetecting(true);
    try {
      const unknownBuf = arrayBuffer as unknown;
      const bytes = unknownBuf instanceof ArrayBuffer
        ? new Uint8Array(unknownBuf)
        : unknownBuf instanceof Uint8Array
          ? unknownBuf as Uint8Array
          : new Uint8Array(await (unknownBuf as Blob).arrayBuffer());
      const ext = imageExtensionForBytes(bytes) ?? 'png';
      // The detector returns original-image pixels (top-left). Prefer natural
      // dimensions parsed from the actual bytes, falling back to document
      // metadata, so bounds validation/clamping never mixes coordinate spaces.
      const byteDims = readImageDimensionsFromBytes(bytes);
      const naturalWidth = byteDims?.width ?? docImageWidth;
      const naturalHeight = byteDims?.height ?? docImageHeight;
      const res = await detectFieldsFromImageBytes(
        bytes,
        `image.${ext}`,
        undefined,
        naturalWidth > 0 && naturalHeight > 0
          ? { width: naturalWidth, height: naturalHeight }
          : undefined,
      );
      const boundsWidth = res.imageWidth > 0 ? res.imageWidth : naturalWidth;
      const boundsHeight = res.imageHeight > 0 ? res.imageHeight : naturalHeight;
      let sanitized = sanitizeImageDetectedFields(res.fields, boundsWidth, boundsHeight);
      if (sanitized.length === 0) {
        const fallbackFields = await detectFallbackImageFieldsFromBytes(bytes, boundsWidth, boundsHeight);
        sanitized = sanitizeImageDetectedFields(fallbackFields, boundsWidth, boundsHeight);
      }
      const mapped: PdfExerciseField[] = sanitized.map((f) => ({
        id: f.id,
        name: f.name,
        type: f.type,
        pageIndex: 0,
        rect: boundsWidth > 0 && boundsHeight > 0
          ? clampImageRect(f.rect, boundsWidth, boundsHeight)
          : { ...f.rect },
        value: f.value,
        required: f.required,
        readOnly: f.readOnly,
        fontSize: f.fontSize,
        textColor: f.textColor,
      }));
      // Candidates only — applied on explicit Применить, never silently.
      setDetectCandidates(mapped);
      setPersistError(null);
    } catch (err) {
      setPersistError(err instanceof Error ? err.message : 'Не удалось найти поля');
      setDetectCandidates(null);
    } finally {
      setIsDetecting(false);
    }
  }, [arrayBuffer, document, previewRole, mode]);

  const handleDetectClick = useCallback(() => {
    if (isDetecting) return;
    void runDetection();
  }, [isDetecting, runDetection]);

  const handleConfirmDetectApply = useCallback(() => {
    if (!detectCandidates) return;
    // N = 0 must never replace/clear existing manual fields.
    if (detectCandidates.length > 0) {
      // Detection apply is a single undoable step (undo restores pre-detection fields).
      applyFieldsRef.current(detectCandidates);
    }
    setDetectCandidates(null);
  }, [detectCandidates]);

  const handleConfirmDetectCancel = useCallback(() => {
    // Cancel never touches existing fields.
    setDetectCandidates(null);
  }, []);

  const handleSelectField = useCallback((fieldId: string | null) => {
    if (previewRole === 'STUDENT') return;
    if (fieldId != null && mode !== 'FILL') return;
    setSelectedFieldId(fieldId);
  }, [previewRole, mode]);

  const handleFieldAdd = useCallback((field: PdfExerciseField) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    const prev = fieldsRef.current;
    if (prev.some((f) => f.id === field.id)) return;
    applyFieldsRef.current([...prev, { ...field, pageIndex: 0 }]);
    setSelectedFieldId(field.id);
  }, [previewRole, mode]);

  const handleFieldDelete = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId((prev) => (prev === fieldId ? null : prev));
  }, [previewRole, mode]);

  const handleFieldMove = useCallback((fieldId: string, rect: import('../../../pdf-form/model/types').PdfRect) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, rect } : f)));
  }, [previewRole, mode]);

  const handleFieldResize = useCallback((fieldId: string, rect: import('../../../pdf-form/model/types').PdfRect) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, rect } : f)));
  }, [previewRole, mode]);

  const handleAnswersChange = useCallback((fieldId: string, answers: string[]) => {
    if (!isAuthoringMode) return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, correctAnswers: answers } : f)));
  }, [isAuthoringMode]);

  const handleSettingsChange = useCallback((fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => {
    if (!isAuthoringMode) return;
    applyFieldsRef.current(fieldsRef.current.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)));
  }, [isAuthoringMode]);

  const handleFieldTypeChange = useCallback((fieldId: string, type: PdfExerciseField['type']) => {
    if (!isAuthoringMode) return;
    applyFieldsRef.current(fieldsRef.current.map((f) =>
      f.id === fieldId ? { ...f, type, value: type === 'CHECKBOX' ? false : '' } : f));
  }, [isAuthoringMode]);

  const [answerSettingsFieldId, setAnswerSettingsFieldId] = useState<string | null>(null);

  const handleDeleteFieldFromSidebar = useCallback((fieldId: string) => {
    if (!isAuthoringMode) return;
    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId(null);
    setAnswerSettingsFieldId(null);
  }, [isAuthoringMode]);

  const selectedFieldIndex = useMemo(() => {
    if (!selectedFieldId) return -1;
    return fields.findIndex((f) => f.id === selectedFieldId);
  }, [fields, selectedFieldId]);

  const answerSettingsField = useMemo(() => fields.find((f) => f.id === answerSettingsFieldId) ?? null, [fields, answerSettingsFieldId]);
  const answerSettingsFieldIndex = useMemo(() => {
    if (!answerSettingsFieldId) return -1;
    return fields.findIndex((f) => f.id === answerSettingsFieldId);
  }, [fields, answerSettingsFieldId]);
  const isAnswerSettingsOpen = !!answerSettingsField && mode === 'FILL' && previewRole === 'CONTENT_MANAGER';

  const handleOpenAnswerSettings = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'FILL') return;
    const field = fields.find((f) => f.id === fieldId);
    // Sidebar edits answers + options; both TEXT and CHECKBOX are supported.
    if (!field || (field.type !== 'TEXT' && field.type !== 'CHECKBOX')) return;
    setSelectedFieldId(fieldId);
    setAnswerSettingsFieldId(fieldId);
  }, [previewRole, mode, fields]);

  const handleCloseAnswerSettings = useCallback(() => setAnswerSettingsFieldId(null), []);

  useEffect(() => {
    if (mode !== 'FILL' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
  }, [mode, answerSettingsFieldId]);
  // Authoring lives only in FILL: entering DESIGN/VIEW resets every active
  // field/text tool, placement request, selection and authoring dialogs.
  useEffect(() => {
    if (mode === 'FILL') return;
    setDesignTool('SELECT');
    setAnnotationTool('SELECT');
    setTextBoxRequest(null);
    setSelectedTextBoxId(null);
    setSelectedFieldId(null);
    setAnswerSettingsFieldId(null);
    setDetectCandidates(null);
  }, [mode]);
  useEffect(() => {
    if (previewRole !== 'CONTENT_MANAGER' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
  }, [previewRole, answerSettingsFieldId]);
  useEffect(() => {
    if (answerSettingsFieldId && !fields.some((f) => f.id === answerSettingsFieldId)) setAnswerSettingsFieldId(null);
  }, [fields, answerSettingsFieldId]);

  // Fill engine (same as PDF card).
  const fill = usePdfFormFill({ fields });
  useEffect(() => {
    fillReconcileRef.current = fill.reconcileFieldIds;
  }, [fill.reconcileFieldIds]);
  const handleFillValueChange = useCallback((fieldId: string, value: string | boolean) => {
    fill.setFieldValue(fieldId, value as unknown as import('../../../pdf-form/model/fillTypes').FieldValue);
  }, [fill]);

  const imageWidth = document?.imageWidth ?? 0;
  const imageHeight = document?.imageHeight ?? 0;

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
          <Alert severity="error" sx={{ fontSize: '0.8rem' }}>Не удалось загрузить данные документа</Alert>
        </Box>
      );
    }
    if (!document) {
      return (
        <Box sx={{ p: 1.5, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>Изображение не найдено</Typography>
          <Typography variant="caption" color="text.secondary">Вопрос существует, но связанный документ отсутствует</Typography>
        </Box>
      );
    }
    if (fileError) {
      return (
        <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Alert severity="error" sx={{ fontSize: '0.8rem' }}>Не удалось загрузить изображение</Alert>
          <Button size="small" variant="outlined" onClick={() => void refetchFile()} sx={{ alignSelf: 'flex-start' }}>Повторить</Button>
        </Box>
      );
    }
    if (!imageUrl || !imageWidth || !imageHeight) {
      if (fileLoading || fileFetching) {
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, p: 2 }}>
            <CircularProgress size={20} />
            <Typography variant="caption" color="text.secondary">Загрузка изображения...</Typography>
            <Skeleton variant="rectangular" height={160} width="100%" sx={{ borderRadius: 1 }} />
          </Box>
        );
      }
      return (
        <Box sx={{ p: 1.5, textAlign: 'center' }}>
          <Typography variant="caption" color="text.secondary">Изображение не загружено</Typography>
        </Box>
      );
    }

    if (pinned) {
      return (
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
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
              activeTool={isAuthoringMode ? (annotationTool !== 'SELECT' ? (annotationTool as ImageDesignTool) : designTool) : null}
              onToolChange={(tool: ImageDesignTool) => {
                if (!isAuthoringMode) return;
                if (tool === 'TEXT_BOX') {
                  handleTextBoxInstantCreate();
                } else if (tool === 'SELECT' || tool === 'TEXT' || tool === 'CHECKBOX') {
                  handleDesignToolChange(tool);
                } else {
                  handleAnnotationToolChange(tool);
                }
              }}
              showDetect={isAuthoringMode}
              onDetect={handleDetectClick}
              detecting={isDetecting}
              zoom={zoom}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onZoomReset={handleZoomReset}
              actions={
                canEditAudio ? (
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
                  {mode !== 'VIEW' && textLayerPage && (
                    <>
                      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                      <span ref={setSearchAnchorRef}>
                        <PdfSearchTrigger onClick={() => setSearchOpen(true)} />
                      </span>
                    </>
                  )}
                  {mode !== 'VIEW' && textFetching && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>Распознавание текста…</Typography>
                  )}
                  {isAuthoringMode && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>Перетащите для создания поля</Typography>
                  )}
                  {isAuthoringMode && (annotationTool === 'PENCIL' || annotationTool === 'BRUSH') && (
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
                  {isAuthoringMode && (annotationTool === 'TEXT_BOX' || selectedTextBox != null) && (
                    <TextBoxStyleControls
                      effectiveColor={effectiveTextBoxColor}
                      effectiveFontSize={effectiveTextBoxFontSize}
                      onColorChange={handleTextBoxColorChange}
                      onFontSizeChange={handleTextBoxFontSizeChange}
                    />
                  )}
                  {isAuthoringMode && annotationTool === 'ERASER' && (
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
                  <Typography variant="caption" color="text.secondary">{imageWidth}×{imageHeight} · {fields.length} полей · {annotations.length} аннотаций{textFetching ? ' · OCR…' : ''}</Typography>
                  {isAuthoringMode && selectedFieldId && (
                    <Typography variant="caption" sx={{ ml: 1, px: 1, py: 0.25, bgcolor: 'primary.main', color: 'white', borderRadius: 1, fontSize: '0.7rem' }}>
                      Поле #{selectedFieldIndex + 1} выбрано
                    </Typography>
                  )}
                </>
              }
            />
          </Box>
          {persistError && (
            <Alert severity="warning" sx={{ mx: 1, mt: 0.5, py: 0, fontSize: '0.75rem' }} onClose={() => setPersistError(null)}>
              {persistError}
            </Alert>
          )}
          {textError && (
            <Alert
              severity="warning"
              sx={{ mx: 1, mt: 0.5, py: 0, fontSize: '0.75rem' }}
              action={<Button size="small" onClick={() => void refetchTextLayer()}>Повторить</Button>}
            >
              Не удалось распознать текст на изображении
            </Alert>
          )}
          <Box ref={textScopeRef} sx={{ flex: 1, minHeight: 0, overflow: 'hidden', bgcolor: '#eef1f5', display: 'flex' }}>
            <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', display: 'flex' }}>
              <ImageViewer
                imageUrl={imageUrl}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                fields={fields}
                annotations={displayedAnnotations}
                mode={mode}
                isStudentPreview={previewRole === 'STUDENT'}
                selectedFieldId={isAuthoringMode ? selectedFieldId : null}
                onFieldSelect={handleSelectField}
                onFieldValueChange={STABLE_NOOP}
                onFieldAdd={isAuthoringMode ? handleFieldAdd : STABLE_NOOP}
                onFieldDelete={isAuthoringMode ? handleFieldDelete : STABLE_NOOP}
                onFieldMove={isAuthoringMode ? handleFieldMove : STABLE_NOOP}
                onFieldResize={isAuthoringMode ? handleFieldResize : STABLE_NOOP}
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
                annotationTool={isAuthoringMode ? annotationTool : 'SELECT'}
                onAnnotationAdd={handleAnnotationCommit}
                onAnnotationUpdate={handleAnnotationUpdate}
                onAnnotationDelete={handleAnnotationDelete}
                placementRequest={isAuthoringMode ? textBoxRequest : null}
                onPlacementCancel={handleTextBoxCancel}
                onTextBoxSelectionChange={handleTextBoxSelectionChange}
                annotationStyles={annotationStyles}
                eraserRadiusPx={eraserRadiusPx}
                designTool={isAuthoringMode ? designTool : 'SELECT'}
                allowDesignAnnotations={isAuthoringMode}
                textLayerPage={textLayerPage}
                searchHighlights={searchHighlights}
              />
              <PdfSearchPanel
                open={searchOpen}
                anchorEl={searchAnchorEl}
                onClose={clearSearch}
                query={searchQuery}
                onQueryChange={handleSearchQueryChange}
                currentIndex={searchCurrentIndex}
                resultCount={searchResultCount}
                onNext={searchNextResult}
                onPrevious={searchPreviousResult}
                activeResult={searchActiveResult}
              />
            </Box>
            {mode !== 'VIEW' && selection?.text.trim() && (
              <PdfTextSelectionActions
                selection={selection}
                onCopy={handleCopySelection}
                onSearch={handleSearchSelection}
                onClose={handleCloseSelection}
              />
            )}
            {isAuthoringMode && isAnswerSettingsOpen && answerSettingsField && (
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
        </Box>
      );
    }

    // Compact preview — same image, no remount of the viewer state
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ overflow: 'hidden', maxHeight: 380, display: 'flex', justifyContent: 'center', borderRadius: '8px', bgcolor: '#fff' }}>
          <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
            <ImageViewer
              imageUrl={imageUrl}
              imageWidth={imageWidth}
              imageHeight={imageHeight}
              fields={fields}
              annotations={displayedAnnotations}
              mode="VIEW"
              selectedFieldId={null}
              onFieldSelect={STABLE_NOOP}
              onFieldValueChange={STABLE_NOOP}
              onFieldAdd={STABLE_NOOP}
              onFieldDelete={STABLE_NOOP}
              onFieldMove={STABLE_NOOP}
              onFieldResize={STABLE_NOOP}
              onTabNavigation={STABLE_NOOP}
              fillValues={fill.values}
              fillActiveFieldId={null}
              onFillFieldValueChange={STABLE_NOOP}
              onFillFieldFocus={STABLE_NOOP}
              onFillTabKey={STABLE_NOOP}
              onFillSetFieldRef={STABLE_NOOP}
              onFillClearActiveField={STABLE_NOOP}
            />
          </Box>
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
            {imageWidth}×{imageHeight} · {fields.length} {fields.length === 1 ? 'поле' : fields.length < 5 ? 'поля' : 'полей'}
          </Typography>
        </Box>
      </Box>
    );
  };

  const headerCursor = draggable && !pinned ? 'grab' : 'default';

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

  const pinnedOverrides = pinned
    ? collapsed
      ? { width: '100%', height: 56, minHeight: 56, maxHeight: 56, maxWidth: 'none' as const }
      : { width: '100%', height: 'calc(100vh - 124px)', minHeight: 480, maxHeight: 'calc(100vh - 124px)', maxWidth: 'none' as const }
    : {};
  const collapsedOverrides = !pinned && collapsed ? { height: 56, minHeight: 56, maxHeight: 56 } : {};

  return (
    <Box
      data-interactive-image-card={block.id}
      sx={{ ...outerCardSx, ...pinnedOverrides, ...collapsedOverrides }}
    >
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
              Интерактивное изображение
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
              aria-label={pinned ? 'Открепить изображение' : 'Закрепить изображение сверху'}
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
            aria-label={collapsed ? 'Развернуть изображение' : 'Свернуть изображение'}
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
          {renderBodyContent()}
        </Box>
      </Box>
    </Box>
  );
}

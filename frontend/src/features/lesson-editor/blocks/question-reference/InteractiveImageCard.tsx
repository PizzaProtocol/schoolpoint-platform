import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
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
import { useEditorHistory } from '../../../pdf-form/hooks/useEditorHistory';
import type { EditorDocumentSnapshot } from '../../../pdf-form/hooks/useEditorHistory';
import type { ImageDesignTool } from './ImageDesignToolbar';
import { detectFieldsFromImageBytes, clampImageRect } from '../../../pdf-form/api/detectorClient';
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
import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from '../../../pdf-form/model/annotationTypes';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { dtoFieldTypeToFormType, formTypeToDtoFieldType } from '../../../pdf-form/model/pdfFieldDisplay';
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

function serializeCorrectAnswers(answers?: string[] | null): string | null {
  if (!answers || answers.length === 0) return null;
  const filtered = answers.filter((a) => a != null);
  if (filtered.length === 0) return null;
  return JSON.stringify(filtered);
}

export function toImageFields(dtoFields: import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseFieldDto[]): PdfExerciseField[] {
  return dtoFields.map((f) => ({
    id: f.id,
    name: f.name,
    type: dtoFieldTypeToFormType(f.fieldType),
    pageIndex: 0,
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
  return result;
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
}: InteractiveImageCardProps): ReactNode {
  const theme = useTheme();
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

  useEffect(() => {
    setLocalFields(baseFields);
    setSelectedFieldId(null);
    // History reset lives in the annotations identity effect below (same
    // commit, so a document switch resets exactly once with fresh slices).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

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
    if (m !== 'DESIGN' && (annotationTool === 'PENCIL' || annotationTool === 'BRUSH' || annotationTool === 'ERASER' || annotationTool === 'TEXT_BOX')) {
      setAnnotationTool('SELECT');
    }
    if (m === 'VIEW') {
      clearSelection();
      clearSearch();
    }
  }, [annotationTool, clearSelection, clearSearch]);

  // ── Preview Role — local simulation, mirrors InteractivePdfCard ──
  const [previewRole, setPreviewRole] = useState<PdfPreviewRole>('CONTENT_MANAGER');
  const [roleTransients, setRoleTransients] = useState<Record<Exclude<PdfPreviewRole, 'CONTENT_MANAGER'>, PdfAnnotation[]>>({ STUDENT: [], TEACHER: [] });
  const transientAnnotations = useMemo(
    () => (previewRole === 'STUDENT' ? roleTransients.STUDENT : previewRole === 'TEACHER' ? roleTransients.TEACHER : []),
    [previewRole, roleTransients],
  );
  const handlePreviewRoleChange = useCallback((newRole: PdfPreviewRole) => {
    setPreviewRole(newRole);
    if (newRole !== 'CONTENT_MANAGER' && mode === 'DESIGN') {
      setMode('FILL');
      setAnnotationTool('SELECT');
      clearSelection();
      clearSearch();
    }
  }, [mode, clearSelection, clearSearch]);

  // ── DESIGN field tool (Phase 9 M3.5): SELECT disables creation.
  // Mutually exclusive with annotationTool (see handlers below).
  const [designTool, setDesignTool] = useState<'SELECT' | 'TEXT' | 'CHECKBOX'>('SELECT');

  const handleDesignToolChange = useCallback((tool: 'SELECT' | 'TEXT' | 'CHECKBOX') => {
    setDesignTool(tool);
    setAnnotationTool('SELECT');
    setTextBoxRequest(null);
  }, []);

  const annotationPersistTimeoutRef = useRef<number | null>(null);
  const schedulePersistAnnotations = useCallback((nextAnns: PdfAnnotation[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return;
    if (!document?.id || !exerciseId) return;
    if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current);
    annotationPersistTimeoutRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const dtos = nextAnns.map((a, idx) => annotationToDto(a, idx));
          const result = await enqueuePersist(() =>
            pdfExerciseDocumentApi.replaceAnnotations(
              exerciseId, document.id, dtos, documentVersionRef.current,
            ),
          );
          if (result.version != null) documentVersionRef.current = result.version;
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          if (document.id) queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
          setPersistError(null);
        } catch (err) {
          setPersistError(getPdfSaveErrorMessage(err, 'Ошибка сохранения аннотаций'));
        }
      })();
    }, 450);
  }, [document, exerciseId, queryClient, previewRole, enqueuePersist]);

  useEffect(() => () => { if (annotationPersistTimeoutRef.current) window.clearTimeout(annotationPersistTimeoutRef.current); }, []);

  const displayedAnnotations = useMemo(() => {
    if (previewRole === 'CONTENT_MANAGER') return localAnnotations;
    return [...localAnnotations, ...transientAnnotations].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  }, [previewRole, localAnnotations, transientAnnotations]);

  const handleAnnotationAdd = useCallback((ann: PdfAnnotation) => {
    // Authored annotations live in DESIGN only (FILL has no drawing tools).
    if (mode !== 'DESIGN') return;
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
    if (mode !== 'DESIGN') return;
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
    if (mode !== 'DESIGN') return;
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
    // Drawing tools live in DESIGN only (FILL has no drawing tools).
    if (tool === 'HIGHLIGHT' && mode !== 'DESIGN') return;
    if ((tool === 'PENCIL' || tool === 'BRUSH' || tool === 'ERASER' || tool === 'TEXT_BOX') && mode !== 'DESIGN') return;
    setAnnotationTool((prev) => (prev === tool ? 'SELECT' : tool));
    // Mutually exclusive with the DESIGN field tool.
    setDesignTool('SELECT');
    setTextBoxRequest(null);
  }, [mode]);

  // Instant TEXT_BOX creation: every toolbar click is a new command identity
  // (fresh nonce) that appends an independent draft. The layer derives
  // center + cascade placement from its own live viewport. Transiently arms
  // the tool so the text layer mounts; commit/cancel disarm it again.
  const handleTextBoxInstantCreate = useCallback(() => {
    const w = document?.imageWidth ?? 0;
    const h = document?.imageHeight ?? 0;
    if (!w || !h) return;
    if (previewRole !== 'CONTENT_MANAGER') return;
    setTextBoxRequest({
      nonce: (textBoxNonceRef.current += 1),
    });
    setAnnotationTool('TEXT_BOX');
    setDesignTool('SELECT');
  }, [document, previewRole]);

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
  const schedulePersist = useCallback((nextFields: PdfExerciseField[]) => {
    if (previewRole !== 'CONTENT_MANAGER') return;
    if (!document?.id || !exerciseId) return;
    if (persistTimeoutRef.current) window.clearTimeout(persistTimeoutRef.current);
    persistTimeoutRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const fieldDtos = nextFields.map((f, idx) => ({
            id: f.id,
            pageIndex: 0,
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
          const result = await enqueuePersist(() =>
            pdfExerciseDocumentApi.replaceFields(
              exerciseId,
              document.id,
              fieldDtos as unknown as import('../../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseFieldDto[],
              documentVersionRef.current,
            ),
          );
          if (result.version != null) documentVersionRef.current = result.version;
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          if (document.id) queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, document.id) });
          setPersistError(null);
        } catch (err) {
          setPersistError(getPdfSaveErrorMessage(err, 'Ошибка сохранения'));
        }
      })();
    }, 450);
  }, [document, exerciseId, queryClient, previewRole, enqueuePersist]);

  useEffect(() => () => { if (persistTimeoutRef.current) window.clearTimeout(persistTimeoutRef.current); }, []);

  // ── Shared undo/redo over the authored document (fields + annotations) ──
  // Declared after both schedulePersist callbacks (used by onRestore/apply).
  const editorHistory = useEditorHistory(
    { fields: [], annotations: [] },
    {
      enabled: mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER',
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

  // ── Automatic field detection (Phase 9 M3.5, DESIGN only) ──
  // Candidates awaiting explicit confirmation (non-null = dialog open).
  // The user confirms the DETECTION RESULT (count), never a blind pre-run consent.
  const [detectCandidates, setDetectCandidates] = useState<PdfExerciseField[] | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const runDetection = useCallback(async () => {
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
      const res = await detectFieldsFromImageBytes(bytes, `image.${ext}`);
      const mapped: PdfExerciseField[] = res.fields.map((f) => ({
        id: f.id,
        name: f.name,
        type: f.type,
        pageIndex: 0,
        rect: docImageWidth > 0 && docImageHeight > 0
          ? clampImageRect(f.rect, docImageWidth, docImageHeight)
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
  }, [arrayBuffer, document]);

  const handleDetectClick = useCallback(() => {
    if (isDetecting) return;
    void runDetection();
  }, [isDetecting, runDetection]);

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

  const handleSelectField = useCallback((fieldId: string | null) => {
    if (previewRole === 'STUDENT') return;
    setSelectedFieldId(fieldId);
  }, [previewRole]);

  const handleFieldAdd = useCallback((field: PdfExerciseField) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    const prev = fieldsRef.current;
    if (prev.some((f) => f.id === field.id)) return;
    applyFieldsRef.current([...prev, { ...field, pageIndex: 0 }]);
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

  const [answerSettingsFieldId, setAnswerSettingsFieldId] = useState<string | null>(null);

  const handleDeleteFieldFromSidebar = useCallback((fieldId: string) => {
    applyFieldsRef.current(fieldsRef.current.filter((f) => f.id !== fieldId));
    setSelectedFieldId(null);
    setAnswerSettingsFieldId(null);
  }, []);

  const selectedFieldIndex = useMemo(() => {
    if (!selectedFieldId) return -1;
    return fields.findIndex((f) => f.id === selectedFieldId);
  }, [fields, selectedFieldId]);

  const answerSettingsField = useMemo(() => fields.find((f) => f.id === answerSettingsFieldId) ?? null, [fields, answerSettingsFieldId]);
  const answerSettingsFieldIndex = useMemo(() => {
    if (!answerSettingsFieldId) return -1;
    return fields.findIndex((f) => f.id === answerSettingsFieldId);
  }, [fields, answerSettingsFieldId]);
  const isAnswerSettingsOpen = !!answerSettingsField && mode === 'DESIGN' && previewRole === 'CONTENT_MANAGER';

  const handleOpenAnswerSettings = useCallback((fieldId: string) => {
    if (previewRole !== 'CONTENT_MANAGER' || mode !== 'DESIGN') return;
    const field = fields.find((f) => f.id === fieldId);
    // Sidebar edits answers + options; both TEXT and CHECKBOX are supported.
    if (!field || (field.type !== 'TEXT' && field.type !== 'CHECKBOX')) return;
    setSelectedFieldId(fieldId);
    setAnswerSettingsFieldId(fieldId);
  }, [previewRole, mode, fields]);

  const handleCloseAnswerSettings = useCallback(() => setAnswerSettingsFieldId(null), []);

  useEffect(() => {
    if (mode !== 'DESIGN' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
  }, [mode, answerSettingsFieldId]);
  useEffect(() => {
    if (previewRole !== 'CONTENT_MANAGER' && answerSettingsFieldId) setAnswerSettingsFieldId(null);
  }, [previewRole, answerSettingsFieldId]);
  useEffect(() => {
    if (answerSettingsFieldId && !fields.some((f) => f.id === answerSettingsFieldId)) setAnswerSettingsFieldId(null);
  }, [fields, answerSettingsFieldId]);

  // Fill engine (same as PDF card).
  const fill = usePdfFormFill({ fields });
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
              activeTool={mode === 'DESIGN' ? (annotationTool !== 'SELECT' ? (annotationTool as ImageDesignTool) : designTool) : null}
              onToolChange={(tool: ImageDesignTool) => {
                if (tool === 'TEXT_BOX') {
                  handleTextBoxInstantCreate();
                } else if (tool === 'SELECT' || tool === 'TEXT' || tool === 'CHECKBOX') {
                  handleDesignToolChange(tool);
                } else {
                  handleAnnotationToolChange(tool);
                }
              }}
              showDetect
              onDetect={handleDetectClick}
              detecting={isDetecting}
              zoom={zoom}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onZoomReset={handleZoomReset}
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
                  {(annotationTool === 'TEXT_BOX' || selectedTextBox != null) && mode === 'DESIGN' && (
                    <TextBoxStyleControls
                      effectiveColor={effectiveTextBoxColor}
                      effectiveFontSize={effectiveTextBoxFontSize}
                      onColorChange={handleTextBoxColorChange}
                      onFontSizeChange={handleTextBoxFontSizeChange}
                    />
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
                  <Typography variant="caption" color="text.secondary">{imageWidth}×{imageHeight} · {fields.length} полей · {annotations.length} аннотаций{textFetching ? ' · OCR…' : ''}</Typography>
                  {selectedFieldId && (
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
                selectedFieldId={selectedFieldId}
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
                annotationTool={mode === 'DESIGN' ? annotationTool : 'SELECT'}
                onAnnotationAdd={handleAnnotationCommit}
                onAnnotationUpdate={handleAnnotationUpdate}
                onAnnotationDelete={handleAnnotationDelete}
                placementRequest={textBoxRequest}
                onPlacementCancel={handleTextBoxCancel}
                onTextBoxSelectionChange={handleTextBoxSelectionChange}
                annotationStyles={annotationStyles}
                eraserRadiusPx={eraserRadiusPx}
                designTool={designTool}
                allowDesignAnnotations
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
          {renderBodyContent()}
        </Box>
      </Box>
    </Box>
  );
}

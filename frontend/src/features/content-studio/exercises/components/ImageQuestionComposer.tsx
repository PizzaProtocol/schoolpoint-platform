import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  Dialog,
  IconButton,
  Typography,
  Button,
  Box,
  CircularProgress,
  Paper,
  Alert,
  Tooltip,
  Divider,
} from '@mui/material';
import ImageIcon from '@mui/icons-material/Image';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';

import { ImageViewer } from '../../../pdf-form/components/ImageViewer';
import type { TextBoxPlacementRequest } from '../../../pdf-form/components/PdfTextAnnotationLayer';
import type { PdfExerciseField, EditorMode } from '../../../pdf-form/model/types';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from '../../../pdf-form/model/annotationTypes';
import {
  DEFAULT_ANNOTATION_STYLES,
  ANNOTATION_COLORS,
  ANNOTATION_DEFAULTS,
  ANNOTATION_WIDTH_PRESETS,
  ERASER_SIZE_PRESETS,
  isValidPdfAnnotation,
} from '../../../pdf-form/model/annotationTypes';
import { arePdfFieldsSemanticallyEqual } from '../../../pdf-form/model/arePdfFieldsEqual';
import { getPdfSaveErrorMessage } from '../../../pdf-form/model/pdfSaveErrors';
import { withTextBoxColor, withTextBoxFontSize } from '../../../pdf-form/model/textBoxLogic';
import { TextBoxStyleControls } from '../../../pdf-form/components/TextBoxStyleControls';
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
import { PdfFieldAnswersSidebar } from '../../../lesson-editor/blocks/question-reference/PdfFieldAnswersSidebar';
import {
  toImageAnnotations,
  parseCorrectAnswers,
  imageExtensionForBytes,
} from '../../../lesson-editor/blocks/question-reference/InteractiveImageCard';
import { pdfExerciseDocumentApi, type PdfExerciseDocumentDto } from '../api/pdfExerciseDocument.api';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { dtoFieldTypeToFormType } from '../../../pdf-form/model/pdfFieldDisplay';
import { normalizeTrueFalse } from '../../../pdf-form/model/trueFalse';
import { useEditorHistory } from '../../../pdf-form/hooks/useEditorHistory';
import { usePdfFormFill } from '../../../pdf-form/hooks/usePdfFormFill';
// Same segmented toolbar the Lesson Editor card uses. Authoring (field tools,
// annotation tools, detection, OCR text) lives in the FILL mode.
import { FormEditorToolbar } from '../../../lesson-editor/blocks/question-reference/FormEditorToolbar';
import type { ImageDesignTool } from '../../../lesson-editor/blocks/question-reference/ImageDesignToolbar';
import { ExerciseComposerHeader } from './ExerciseComposerHeader';
import { ComposerOverflowMenu } from './ComposerOverflowMenu';

export interface ImageExerciseDraft {
  id: string;
  exerciseId: number;
  fileName: string;
  mimeType: string;
  imageWidth: number;
  imageHeight: number;
  fields: PdfExerciseField[];
  /** Authored annotations (Pencil/Brush/Highlight), canonical image pixels. */
  annotations: PdfAnnotation[];
  /** Raw image binary buffer for upload to backend. */
  imageBuffer: ArrayBuffer;
  createdAt: string;
}

const ACCEPTED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const ACCEPTED_MIME = ['image/png', 'image/jpeg', 'image/webp'];
const CLIENT_MAX_BYTES = 10 * 1024 * 1024;

function mapDtoToField(dto: PdfExerciseDocumentDto['fields'][number]): PdfExerciseField {
  const rawValue = (dto as unknown as { value?: string | null }).value;
  const type = dtoFieldTypeToFormType(dto.fieldType);
  const value: string | boolean = rawValue == null
    ? ''
    : type === 'CHECKBOX'
      ? rawValue === 'true'
      : type === 'TRUE_FALSE'
        ? (normalizeTrueFalse(rawValue) ?? '')
        : rawValue;
  const dtoWithStyle = dto as unknown as { fontSize?: number | null; textColor?: string | null };
  const dtoWithAnswers = dto as unknown as { correctAnswers?: string | null; caseSensitive?: boolean | null; exactMatch?: boolean | null };
  return {
    id: dto.id,
    name: dto.name,
    type,
    pageIndex: 0,
    rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
    value,
    required: dto.required,
    readOnly: dto.readOnly,
    fontSize: dtoWithStyle.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: dtoWithStyle.textColor ?? '#000000',
    correctAnswers: parseCorrectAnswers(dtoWithAnswers.correctAnswers ?? null),
    caseSensitive: dtoWithAnswers.caseSensitive ?? false,
    exactMatch: dtoWithAnswers.exactMatch ?? false,
  };
}

function decodeImageDimensions(buffer: ArrayBuffer, mimeType: string): Promise<{ url: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([buffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url);
        reject(new Error('Повреждённое изображение: не удалось определить размеры'));
        return;
      }
      resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Повреждённое изображение: файл не декодируется'));
    };
    img.src = url;
  });
}

export interface ImageQuestionComposerProps {
  open: boolean;
  onClose: () => void;
  exerciseId: number;
  existingDocument?: PdfExerciseDocumentDto | null;
  onSaveDraft: (draft: ImageExerciseDraft) => Promise<void>;
  onSaveExisting?: (documentId: string, fields: PdfExerciseField[], annotations: PdfAnnotation[], expectedVersion?: number | null) => Promise<void>;
}

export function ImageQuestionComposer({
  open,
  onClose,
  exerciseId,
  existingDocument,
  onSaveDraft,
  onSaveExisting,
}: ImageQuestionComposerProps): React.JSX.Element {
  const [fileName, setFileName] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/png');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageWidth, setImageWidth] = useState<number>(0);
  const [imageHeight, setImageHeight] = useState<number>(0);
  const [imageBuffer, setImageBuffer] = useState<ArrayBuffer | null>(null);
  const [bufferChanged, setBufferChanged] = useState(false);
  const [currentFields, setCurrentFields] = useState<PdfExerciseField[] | null>(null);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isLoadingExisting, setIsLoadingExisting] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [existingLoadError, setExistingLoadError] = useState<string | null>(null);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Detection candidates awaiting explicit confirmation. Non-null = dialog open.
  // The user confirms the DETECTION RESULT (count), never a blind pre-run consent.
  const [detectCandidates, setDetectCandidates] = useState<PdfExerciseField[] | null>(null);
  const [zoom, setZoom] = useState(1);
  /** Active field tool (FILL authoring). SELECT disables drag-to-create (mirrors the card toolbar). */
  const [designTool, setDesignTool] = useState<'SELECT' | 'TEXT' | 'CHECKBOX'>('SELECT');
  /** Active annotation tool. Mutually exclusive with designTool (FILL authoring). */
  const [annotationTool, setAnnotationTool] = useState<AnnotationTool>('SELECT');
  /**
   * Composer mode, unified with the PDF standard (Просмотр → Заполнить →
   * Дизайн via the shared FormEditorToolbar switch). FILL is the single
   * authoring path (fields/text/detect); DESIGN shows frames with no authoring
   * tools; VIEW shows the document read-only with the current fill values.
   */
  const [composerMode, setComposerMode] = useState<EditorMode>('FILL');
  const isDesign = composerMode === 'DESIGN';
  const isAuthoringMode = composerMode === 'FILL';
  const isViewPreview = composerMode === 'VIEW';
  const fill = usePdfFormFill({ fields: currentFields ?? [] });
  const [annotationStyles, setAnnotationStyles] = useState<{ PENCIL: AnnotationStyle; BRUSH: AnnotationStyle; TEXT_BOX: AnnotationStyle }>({
    PENCIL: { ...DEFAULT_ANNOTATION_STYLES.PENCIL },
    BRUSH: { ...DEFAULT_ANNOTATION_STYLES.BRUSH },
    TEXT_BOX: { ...DEFAULT_ANNOTATION_STYLES.TEXT_BOX },
  });
  const [textBoxRequest, setTextBoxRequest] = useState<TextBoxPlacementRequest | null>(null);
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(null);
  const [answerSettingsFieldId, setAnswerSettingsFieldId] = useState<string | null>(null);
  const textBoxNonceRef = useRef(0);
  const [eraserRadiusPx, setEraserRadiusPx] = useState<number>(ERASER_SIZE_PRESETS.MEDIUM);
  /** Authored annotations, kept local until explicit Save (matches the composer's save UX). */
  const [currentAnnotations, setCurrentAnnotations] = useState<PdfAnnotation[]>([]);
  const [textLayer, setTextLayer] = useState<TextLayerResponse | null>(null);
  const [isLoadingText, setIsLoadingText] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const textScopeRef = useRef<HTMLDivElement>(null);
  const [searchAnchorEl, setSearchAnchorEl] = useState<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const isEditingExisting = existingDocument != null;
  const currentVersionRef = useRef<number | null>(existingDocument?.version ?? null);
  useEffect(() => {
    if (existingDocument) currentVersionRef.current = existingDocument.version ?? null;
  }, [existingDocument]);

  const currentFieldsRef = useRef(currentFields);
  useEffect(() => {
    currentFieldsRef.current = currentFields;
  }, [currentFields]);

  const annotationsRef = useRef(currentAnnotations);
  useEffect(() => {
    annotationsRef.current = currentAnnotations;
  }, [currentAnnotations]);

  // Shared undo/redo over the authored document (fields + annotations).
  // Tool switches, zoom, selection and focus never enter the history.
  const editorHistory = useEditorHistory(
    { fields: [], annotations: [] },
    {
      enabled: open,
      onRestore: (snapshot) => {
        currentFieldsRef.current = snapshot.fields;
        annotationsRef.current = snapshot.annotations;
        setCurrentFields(snapshot.fields);
        setCurrentAnnotations(snapshot.annotations);
        setSelectedFieldId((prev) => (snapshot.fields.some((f) => f.id === prev) ? prev : null));
      },
    },
  );

  const { commit: historyCommit, undo: historyUndo, redo: historyRedo, reset: historyReset } = editorHistory;

  const setFields = useCallback((next: PdfExerciseField[]) => {
    const prev = currentFieldsRef.current;
    if (prev && arePdfFieldsSemanticallyEqual(prev, next)) return;
    currentFieldsRef.current = next;
    setCurrentFields(next);
    historyCommit({ fields: next, annotations: annotationsRef.current });
  }, [historyCommit]);

  const handleFieldAdd = useCallback((field: PdfExerciseField) => {
    if (!isAuthoringMode) return;
    const prev = currentFieldsRef.current ?? [];
    if (prev.some((f) => f.id === field.id)) return;
    setFields([...prev, { ...field, pageIndex: 0 }]);
    setSelectedFieldId(field.id);
  }, [setFields, isAuthoringMode]);

  const handleFieldDelete = useCallback((fieldId: string) => {
    if (!isAuthoringMode) return;
    setFields((currentFieldsRef.current ?? []).filter((f) => f.id !== fieldId));
    setSelectedFieldId((prev) => (prev === fieldId ? null : prev));
  }, [setFields, isAuthoringMode]);

  const setSearchAnchorRef = useCallback((el: HTMLSpanElement | null) => {
    if (el) setSearchAnchorEl(el);
  }, []);

  const handleDesignToolChange = useCallback((tool: 'SELECT' | 'TEXT' | 'CHECKBOX') => {
    if (!isAuthoringMode) return;
    setDesignTool(tool);
    setAnnotationTool('SELECT');
    setTextBoxRequest(null);
  }, [isAuthoringMode]);

  const handleAnnotationToolChange = useCallback((tool: AnnotationTool) => {
    if (!isAuthoringMode) return;
    setAnnotationTool((prev) => (prev === tool ? 'SELECT' : tool));
    setDesignTool('SELECT');
    setTextBoxRequest(null);
  }, [isAuthoringMode]);

  // Authoring lives in FILL. Entering DESIGN (or VIEW) resets all active
  // field/text tools, placement state and authoring dialogs.
  const handleModeChange = useCallback((nextMode: EditorMode) => {
    setComposerMode(nextMode);
    if (nextMode !== 'FILL') {
      setDesignTool('SELECT');
      setAnnotationTool('SELECT');
      setTextBoxRequest(null);
      setSelectedTextBoxId(null);
      setSelectedFieldId(null);
      setAnswerSettingsFieldId(null);
      setDetectCandidates(null);
    }
  }, []);

  const handleAnnotationStyleChange = useCallback((tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>, style: Partial<AnnotationStyle>) => {
    setAnnotationStyles((prev) => ({
      ...prev,
      [tool]: { ...prev[tool], ...style },
    }));
  }, []);

  // Selected TEXT_BOX mirrored from the annotation layer (same pattern as the
  // lesson card and the PDF editors): the toolbar shows its font size/color
  // and edits apply to it. Shared UI lives in TextBoxStyleControls.
  const handleTextBoxSelectionChange = useCallback((annotationId: string | null) => {
    setSelectedTextBoxId(annotationId);
  }, []);

  const handleAnnotationAdd = useCallback((ann: PdfAnnotation) => {
    if (!isAuthoringMode) return;
    const prev = annotationsRef.current;
    if (prev.some((a) => a.id === ann.id)) return;
    const next = [...prev, ann].sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id));
    annotationsRef.current = next;
    setCurrentAnnotations(next);
    historyCommit({ fields: currentFieldsRef.current ?? [], annotations: next });
  }, [historyCommit, isAuthoringMode]);

  const handleAnnotationDelete = useCallback((annId: string) => {
    if (!isAuthoringMode) return;
    const prev = annotationsRef.current;
    if (!prev.some((a) => a.id === annId)) return;
    const next = prev.filter((a) => a.id !== annId);
    annotationsRef.current = next;
    setCurrentAnnotations(next);
    historyCommit({ fields: currentFieldsRef.current ?? [], annotations: next });
    setSelectedTextBoxId((prevId) => (prevId === annId ? null : prevId));
  }, [historyCommit, isAuthoringMode]);

  const selectedTextBox = useMemo(
    () => currentAnnotations.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX') ?? null,
    [currentAnnotations, selectedTextBoxId],
  );
  const effectiveTextBoxFontSize = selectedTextBox?.fontSize ?? annotationStyles.TEXT_BOX.width;
  const effectiveTextBoxColor = selectedTextBox?.color ?? annotationStyles.TEXT_BOX.color;

  // Dual-write (PDF semantics): tool style for new boxes + immediate update
  // of the selected box through the existing history pipeline.
  const handleTextBoxFontSizeChange = useCallback((fontSize: number) => {
    setAnnotationStyles((prev) => ({
      ...prev,
      TEXT_BOX: { ...prev.TEXT_BOX, width: fontSize },
    }));
    const target = annotationsRef.current.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX');
    if (target) {
      const updated = withTextBoxFontSize(target, fontSize);
      if (updated && updated !== target && isValidPdfAnnotation(updated)) {
        const next = annotationsRef.current.map((a) => (a.id === updated.id ? { ...updated } : a));
        annotationsRef.current = next;
        setCurrentAnnotations(next);
        historyCommit({ fields: currentFieldsRef.current ?? [], annotations: next });
      }
    }
  }, [selectedTextBoxId, historyCommit]);

  const handleTextBoxColorChange = useCallback((color: string) => {
    setAnnotationStyles((prev) => ({
      ...prev,
      TEXT_BOX: { ...prev.TEXT_BOX, color },
    }));
    const target = annotationsRef.current.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX');
    if (target) {
      const updated = withTextBoxColor(target, color);
      if (updated && updated !== target && isValidPdfAnnotation(updated)) {
        const next = annotationsRef.current.map((a) => (a.id === updated.id ? { ...updated } : a));
        annotationsRef.current = next;
        setCurrentAnnotations(next);
        historyCommit({ fields: currentFieldsRef.current ?? [], annotations: next });
      }
    }
  }, [selectedTextBoxId, historyCommit]);

  // Instant TEXT_BOX creation (toolbar icon = momentary action, Image-only):
  // every click appends an independent draft (fresh nonce identity); the layer
  // derives center + cascade placement from its live viewport, so repeated
  // clicks never stack. Commit (Enter/blur) is a single history step, Escape
  // cancels cleanly.
  const handleTextBoxInstantCreate = useCallback(() => {
    if (!isAuthoringMode || !imageWidth || !imageHeight) return;
    setTextBoxRequest({
      nonce: (textBoxNonceRef.current += 1),
    });
    setAnnotationTool('TEXT_BOX');
    setDesignTool('SELECT');
  }, [isAuthoringMode, imageWidth, imageHeight]);

  // TEXT_BOX commits disarm the transient tool; strokes keep their tool armed.
  const handleAnnotationCommit = useCallback((ann: PdfAnnotation) => {
    handleAnnotationAdd(ann);
    if (ann.type === 'TEXT_BOX') {
      setAnnotationTool('SELECT');
      setTextBoxRequest(null);
    }
  }, [handleAnnotationAdd]);

  const handleTextBoxCancel = useCallback(() => {
    setTextBoxRequest(null);
    setAnnotationTool((prev) => (prev === 'TEXT_BOX' ? 'SELECT' : prev));
  }, []);

  const handleAnnotationUpdate = useCallback((updated: PdfAnnotation) => {
    if (!isAuthoringMode) return;
    if (!isValidPdfAnnotation(updated)) return;
    const prev = annotationsRef.current;
    if (!prev.some((a) => a.id === updated.id)) return;
    const next = prev.map((a) => (a.id === updated.id ? { ...updated } : a));
    annotationsRef.current = next;
    setCurrentAnnotations(next);
    historyCommit({ fields: currentFieldsRef.current ?? [], annotations: next });
  }, [historyCommit, isAuthoringMode]);

  const textLayerPage = textLayer?.pages.find((p) => p.pageIndex === 0) ?? null;
  // Stable identity: usePdfTextSelection resets the selection whenever this array changes.
  const textPages = useMemo(() => (textLayerPage ? [textLayerPage] : []), [textLayerPage]);
  const { selection, clearSelection } = usePdfTextSelection(textPages, textScopeRef);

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
  } = usePdfSearch(textLayer);

  const handleCopySelection = useCallback(() => {
    const text = selection?.text;
    if (text) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    clearSelection();
    // Drop the DOM range too: otherwise the stale highlight lingers after the
    // popup closes and the next drag starts a text drag-and-drop instead of a selection.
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

  // ── Answer Settings (same panel the Lesson Editor card uses) ──
  const answerSettingsField = (currentFields ?? []).find((f) => f.id === answerSettingsFieldId) ?? null;
  const answerSettingsFieldIndex = (currentFields ?? []).findIndex((f) => f.id === answerSettingsFieldId);
  const isAnswerSettingsOpen = !!answerSettingsField;

  const handleOpenAnswerSettings = useCallback((fieldId: string) => {
    if (!isAuthoringMode) return;
    const field = currentFieldsRef.current?.find((f) => f.id === fieldId);
    // Sidebar edits answers + options; both TEXT and CHECKBOX are supported.
    if (!field || (field.type !== 'TEXT' && field.type !== 'CHECKBOX')) return;
    setSelectedFieldId(fieldId);
    setAnswerSettingsFieldId(fieldId);
  }, [isAuthoringMode]);

  const handleCloseAnswerSettings = useCallback(() => setAnswerSettingsFieldId(null), []);

  const handleDeleteFieldFromSidebar = useCallback((fieldId: string) => {
    if (!isAuthoringMode) return;
    setFields((currentFieldsRef.current ?? []).filter((f) => f.id !== fieldId));
    setSelectedFieldId(null);
    setAnswerSettingsFieldId(null);
  }, [setFields, isAuthoringMode]);

  const handleAnswersChange = useCallback((fieldId: string, answers: string[]) => {
    if (!isAuthoringMode) return;
    setFields((currentFieldsRef.current ?? []).map((f) => (f.id === fieldId ? { ...f, correctAnswers: answers } : f)));
  }, [setFields, isAuthoringMode]);

  const handleSettingsChange = useCallback((fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => {
    if (!isAuthoringMode) return;
    setFields((currentFieldsRef.current ?? []).map((f) => (f.id === fieldId ? { ...f, ...patch } : f)));
  }, [setFields, isAuthoringMode]);

  const handleFieldTypeChange = useCallback((fieldId: string, type: PdfExerciseField['type']) => {
    if (!isAuthoringMode) return;
    setFields((currentFieldsRef.current ?? []).map((f) =>
      f.id === fieldId ? { ...f, type, value: type === 'CHECKBOX' ? false : '' } : f));
  }, [setFields, isAuthoringMode]);

  useEffect(() => {
    if (answerSettingsFieldId && !(currentFieldsRef.current ?? []).some((f) => f.id === answerSettingsFieldId)) {
      setAnswerSettingsFieldId(null);
    }
  }, [currentFields, answerSettingsFieldId]);

  const searchHighlights: PdfAnnotation[] = !searchOpen || !searchActiveResult ? [] : [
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

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const resetState = useCallback(() => {
    revokeObjectUrl();
    setFileName(null);
    setImageUrl(null);
    setImageWidth(0);
    setImageHeight(0);
    setImageBuffer(null);
    setBufferChanged(false);
    setCurrentFields(null);
    setSelectedFieldId(null);
    setSelectedTextBoxId(null);
    setZoom(1);
    setDesignTool('SELECT');
    setAnnotationTool('SELECT');
    setCurrentAnnotations([]);
    setTextLayer(null);
    setTextError(null);
    setSearchAnchorEl(null);
    clearSelection();
    clearSearch();
    setFileError(null);
    setExistingLoadError(null);
    setDetectError(null);
    setSaveError(null);
    setDetectCandidates(null);
    currentVersionRef.current = null;
    historyReset({ fields: [], annotations: [] });
    setIsSaving(false);
    setComposerMode('FILL');
  }, [revokeObjectUrl, clearSelection, clearSearch, historyReset]);

  useEffect(() => () => revokeObjectUrl(), [revokeObjectUrl]);

  // Load existing IMAGE document: bytes + server-side dims + fields.
  const existingDocId = existingDocument?.id;
  useEffect(() => {
    if (!open || !isEditingExisting || existingDocId == null) return;
    const docId = existingDocId;
    let cancelled = false;
    (async () => {
      setIsLoadingExisting(true);
      setExistingLoadError(null);
      try {
        const fetched = await pdfExerciseDocumentApi.getDocument(exerciseId, docId);
        if (cancelled) return;
        const buffer = await pdfExerciseDocumentApi.downloadFile(exerciseId, docId);
        if (cancelled) return;
        const bufUnknown: unknown = buffer;
        const arrayBuffer: ArrayBuffer = bufUnknown instanceof ArrayBuffer
          ? bufUnknown
          : bufUnknown instanceof Uint8Array
            ? (bufUnknown.buffer as ArrayBuffer)
            : bufUnknown instanceof Blob
              ? await bufUnknown.arrayBuffer()
              : buffer as unknown as ArrayBuffer;
        const sniffed = imageExtensionForBytes(new Uint8Array(arrayBuffer));
        const mime = sniffed === 'jpg'
          ? 'image/jpeg'
          : sniffed === 'webp'
            ? 'image/webp'
            : 'image/png';
        const decoded = await decodeImageDimensions(arrayBuffer, mime);
        if (cancelled) {
          URL.revokeObjectURL(decoded.url);
          return;
        }
        revokeObjectUrl();
        objectUrlRef.current = decoded.url;
        setImageUrl(decoded.url);
        setImageBuffer(arrayBuffer);
        // Decoded naturalWidth/naturalHeight are the actual pixel space used by
        // the IMAGE detector and viewer; server metadata is only a fallback.
        const resolvedWidth = decoded.width > 0 ? decoded.width : (fetched.imageWidth ?? 0);
        const resolvedHeight = decoded.height > 0 ? decoded.height : (fetched.imageHeight ?? 0);
        setImageWidth(resolvedWidth);
        setImageHeight(resolvedHeight);
        setFileName(fetched.title || docId);
        currentVersionRef.current = fetched.version ?? currentVersionRef.current;
        const loadedFields = (fetched.fields ?? []).map(mapDtoToField);
        const loadedAnnotations = toImageAnnotations(fetched.annotations ?? []);
        currentFieldsRef.current = loadedFields;
        annotationsRef.current = loadedAnnotations;
        setCurrentFields(loadedFields);
        setCurrentAnnotations(loadedAnnotations);
        historyReset({ fields: loadedFields, annotations: loadedAnnotations });
      } catch (err) {
        if (!cancelled) {
          setExistingLoadError(err instanceof Error ? err.message : 'Не удалось загрузить документ');
        }
      } finally {
        if (!cancelled) setIsLoadingExisting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, isEditingExisting, existingDocId, exerciseId, revokeObjectUrl, historyReset]);

  // OCR text layer for the current image bytes (single source of truth: /api/detect-text).
  // Reloads whenever the image changes; coordinates are canonical top-left pixels.
  useEffect(() => {
    if (!open || !imageBuffer || !fileName) return;
    let cancelled = false;
    const controller = new AbortController();
    (async () => {
      setIsLoadingText(true);
      setTextError(null);
      try {
        const bytes = new Uint8Array(imageBuffer);
        const ext = imageExtensionForBytes(bytes) ?? 'png';
        const layer = await fetchTextLayer(bytes, `image.${ext}`, {
          signal: controller.signal,
        });
        if (!cancelled) setTextLayer(layer);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setTextLayer(null);
        setTextError(err instanceof Error ? err.message : 'Не удалось распознать текст');
      } finally {
        if (!cancelled) setIsLoadingText(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, imageBuffer, fileName]);

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [resetState, onClose]);

  const loadFile = useCallback(async (file: File) => {
    setFileError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ACCEPTED_EXTENSIONS.includes(ext) || (file.type && !ACCEPTED_MIME.includes(file.type))) {
      setFileError('Поддерживаются только PNG, JPEG и WebP');
      return;
    }
    if (file.size > CLIENT_MAX_BYTES) {
      setFileError('Файл слишком большой (максимум 10 МБ)');
      return;
    }
    setIsLoadingFile(true);
    try {
      const buffer = await file.arrayBuffer();
      const sniffed = imageExtensionForBytes(new Uint8Array(buffer));
      const mime = file.type || (sniffed === 'jpg'
        ? 'image/jpeg'
        : sniffed === 'webp'
          ? 'image/webp'
          : 'image/png');
      const decoded = await decodeImageDimensions(buffer, mime);
      revokeObjectUrl();
      objectUrlRef.current = decoded.url;
      setImageUrl(decoded.url);
      setImageBuffer(buffer);
      setImageWidth(decoded.width);
      setImageHeight(decoded.height);
      setFileName(file.name);
      setMimeType(mime);
      setBufferChanged(true);
      setCurrentFields((prev) => prev ?? []);
      // A new image invalidates previous annotations and OCR: reload both from scratch.
      setCurrentAnnotations([]);
      setAnnotationTool('SELECT');
      setDesignTool('SELECT');
      setTextLayer(null);
      setTextError(null);
      clearSelection();
      clearSearch();
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Не удалось прочитать файл');
    } finally {
      setIsLoadingFile(false);
    }
  }, [revokeObjectUrl, clearSelection, clearSearch]);

  const handleFileSelect = useCallback((file: File) => {
    void loadFile(file);
  }, [loadFile]);

  const handleChangeFile = useCallback(() => {
    revokeObjectUrl();
    setImageUrl(null);
    setImageBuffer(null);
    setBufferChanged(false);
    setCurrentFields(null);
    setCurrentAnnotations([]);
    historyReset({ fields: [], annotations: [] });
    setAnnotationTool('SELECT');
    setDesignTool('SELECT');
    setTextLayer(null);
    setTextError(null);
    clearSelection();
    clearSearch();
    requestAnimationFrame(() => {
      const target = headerFileInputRef.current ?? fileInputRef.current;
      target?.click();
    });
  }, [revokeObjectUrl, clearSelection, clearSearch, historyReset]);

  const runDetection = useCallback(async () => {
    if (!isAuthoringMode) return;
    if (!imageBuffer || !fileName || !imageWidth || !imageHeight) return;
    setIsDetecting(true);
    setDetectError(null);
    try {
      const bytes = new Uint8Array(imageBuffer);
      // The stored title may not carry an image extension; sniff bytes so the
      // detector always receives a filename whose MIME matches the payload.
      const ext = imageExtensionForBytes(bytes) ?? 'png';
      const res = await detectFieldsFromImageBytes(
        bytes,
        `image.${ext}`,
        undefined,
        { width: imageWidth, height: imageHeight },
      );
      const boundsWidth = res.imageWidth > 0 ? res.imageWidth : imageWidth;
      const boundsHeight = res.imageHeight > 0 ? res.imageHeight : imageHeight;
      let mapped = sanitizeImageDetectedFields(res.fields, boundsWidth, boundsHeight)
        .map((f) => ({
          ...f,
          pageIndex: 0,
          rect: clampImageRect(f.rect, boundsWidth, boundsHeight),
        }))
        .filter((f) => f.rect.width > 0 && f.rect.height > 0);
      if (mapped.length === 0) {
        const fallbackFields = await detectFallbackImageFieldsFromBytes(bytes, boundsWidth, boundsHeight);
        mapped = sanitizeImageDetectedFields(fallbackFields, boundsWidth, boundsHeight)
          .map((f) => ({
            ...f,
            pageIndex: 0,
            rect: clampImageRect(f.rect, boundsWidth, boundsHeight),
          }))
          .filter((f) => f.rect.width > 0 && f.rect.height > 0);
      }
      // TEMP-DIAG (runtime checkbox audit, remove after root-cause is fixed).
      if (import.meta.env.DEV || import.meta.env.VITE_DETECT_DIAG === '1') {
        const byType = new Map<string, number>();
        for (const f of mapped) byType.set(f.type, (byType.get(f.type) ?? 0) + 1);
            console.debug('[diag-detect] received candidates', {
          total: mapped.length,
          byType: Object.fromEntries(byType),
          uniqueIds: new Set(mapped.map((f) => f.id)).size,
          checkboxes: mapped
            .filter((f) => f.type === 'CHECKBOX')
            .map((f) => ({ id: f.id, rect: f.rect })),
        });
      }
      // Candidates only — applied on explicit Применить, never silently.
      setDetectCandidates(mapped);
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : 'Не удалось найти поля');
      setDetectCandidates(null);
    } finally {
      setIsDetecting(false);
    }
  }, [isAuthoringMode, imageBuffer, fileName, imageWidth, imageHeight]);

  const handleDetectClick = useCallback(() => {
    if (isDetecting || !isAuthoringMode) return;
    void runDetection();
  }, [isDetecting, isAuthoringMode, runDetection]);

  /**
   * Delete the working image (fields + annotations go with it). Local-only:
   * nothing is persisted until an explicit Save, and with no file loaded the
   * Save action stays hidden — mirroring "clear all fields" semantics.
   */
  const handleDeleteImage = useCallback(() => {
    if (!window.confirm('Удалить изображение и все размеченные поля?')) return;
    resetState();
  }, [resetState]);

  const handleConfirmDetectApply = useCallback(() => {
    // TEMP-DIAG (runtime checkbox audit, remove after root-cause is fixed).
    if (detectCandidates && (import.meta.env.DEV || import.meta.env.VITE_DETECT_DIAG === '1')) {
      const byType = new Map<string, number>();
      for (const f of detectCandidates) byType.set(f.type, (byType.get(f.type) ?? 0) + 1);
        console.debug('[diag-detect] applied fields', {
        total: detectCandidates.length,
        byType: Object.fromEntries(byType),
        uniqueIds: new Set(detectCandidates.map((f) => f.id)).size,
      });
    }
    // N = 0 must never replace/clear existing manual fields.
    if (detectCandidates && detectCandidates.length > 0) setFields(detectCandidates);
    setDetectCandidates(null);
  }, [detectCandidates, setFields]);

  const handleConfirmDetectCancel = useCallback(() => {
    // Cancel never touches existing fields.
    setDetectCandidates(null);
  }, []);

  const handleSave = useCallback(async () => {
    const fieldsToSave = structuredClone(currentFieldsRef.current ?? []);
    const annotationsToSave = structuredClone(annotationsRef.current);
    setSaveError(null);

    if (isEditingExisting && existingDocument && onSaveExisting) {
      setIsSaving(true);
      try {
        if (bufferChanged && imageBuffer) {
          const file = new File([imageBuffer], fileName ?? 'image.png', { type: mimeType });
          const updatedDoc = await pdfExerciseDocumentApi.updateDocumentFile(
            exerciseId, existingDocument.id, file, 1, null, 'IMAGE',
          );
          if (updatedDoc?.version != null) currentVersionRef.current = updatedDoc.version;
        }
        await onSaveExisting(
          existingDocument.id, fieldsToSave, annotationsToSave, currentVersionRef.current,
        );
        handleClose();
      } catch (err) {
        if (err && typeof err === 'object' && typeof (err as { currentVersion?: unknown }).currentVersion === 'number') {
          currentVersionRef.current = (err as { currentVersion: number }).currentVersion;
        }
        setSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения'));
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (!fileName || !imageBuffer || !imageWidth || !imageHeight) return;
    const draft: ImageExerciseDraft = {
      id: crypto.randomUUID(),
      exerciseId,
      fileName,
      mimeType,
      imageWidth,
      imageHeight,
      fields: fieldsToSave,
      annotations: annotationsToSave,
      imageBuffer,
      createdAt: new Date().toISOString(),
    };
    setIsSaving(true);
    try {
      await onSaveDraft(draft);
      handleClose();
    } catch (err) {
      setSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения изображения'));
    } finally {
      setIsSaving(false);
    }
  }, [exerciseId, fileName, mimeType, imageWidth, imageHeight, imageBuffer, bufferChanged,
    onSaveDraft, onSaveExisting, isEditingExisting, existingDocument, handleClose]);

  const ready = imageUrl != null && imageWidth > 0 && !isLoadingFile && !isLoadingExisting;

  return (
    <Dialog fullScreen open={open} onClose={handleClose}>
      <ExerciseComposerHeader
        title={isEditingExisting
          ? 'Интерактивное изображение: редактирование'
          : fileName ? `Интерактивное изображение: ${fileName}` : 'Новое интерактивное изображение'}
        onClose={handleClose}
        actions={ready && (
          <>
            <ComposerOverflowMenu
              fieldsCount={currentFields?.length ?? 0}
              onPreview={() => setComposerMode('VIEW')}
              onDeleteImage={handleDeleteImage}
              onChangeFile={handleChangeFile}
            />
            <Button
              variant="contained"
              color="success"
              size="small"
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} /> : null}
              {isEditingExisting ? 'Сохранить изменения' : 'Сохранить задание'}
            </Button>
            <input
              ref={headerFileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelect(f);
                e.currentTarget.value = '';
              }}
            />
          </>
        )}
      />

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', bgcolor: 'background.default', overflow: 'hidden' }}>
        {(fileError || existingLoadError || detectError || saveError) && (
          <Alert severity="error" sx={{ m: 2 }}>
            {fileError ?? existingLoadError ?? detectError ?? saveError}
          </Alert>
        )}

        {(isLoadingFile || isLoadingExisting) && (
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">
              {isLoadingExisting ? 'Загрузка сохранённого документа...' : 'Чтение изображения...'}
            </Typography>
          </Box>
        )}

        {!ready && !isLoadingFile && !isLoadingExisting && (
          <Box
            sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileSelect(f);
            }}
          >
            <Paper variant="outlined" sx={{ maxWidth: 540, width: '100%', p: 5, textAlign: 'center', borderStyle: 'dashed', borderWidth: 2, borderColor: 'divider', bgcolor: 'background.paper', borderRadius: 3 }}>
              <CloudUploadIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
              <Typography variant="h6" fontWeight={600} gutterBottom>
                Загрузите изображение
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                PNG, JPEG или WebP, до 10 МБ. После загрузки можно разметить поля для ответов вручную или автоматически.
              </Typography>
              <Button variant="contained" startIcon={<ImageIcon />} onClick={() => fileInputRef.current?.click()} sx={{ px: 3, py: 1 }}>
                Выбрать изображение
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelect(f);
                  e.currentTarget.value = '';
                }}
              />
            </Paper>
          </Box>
        )}

        {ready && (
          <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 0.5, flexWrap: 'wrap' }}>
              <FormEditorToolbar
                mode={composerMode}
                onModeChange={handleModeChange}
                canUndo={editorHistory.canUndo}
                canRedo={editorHistory.canRedo}
                onUndo={historyUndo}
                onRedo={historyRedo}
                activeTool={isAuthoringMode ? (annotationTool !== 'SELECT' ? (annotationTool as ImageDesignTool) : designTool) : null}
                onToolChange={(tool) => {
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
                disabled={isSaving}
                zoom={zoom}
                onZoomIn={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10))}
                onZoomOut={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))}
                meta={
                  <>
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
                            <Button key={key} size="small" variant={eraserRadiusPx === val ? 'contained' : 'text'} onClick={() => setEraserRadiusPx(val)} sx={{ minWidth: 28, px: 0.25, py: 0.15, fontSize: '0.7rem' }}>
                              {key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}
                            </Button>
                          ))}
                        </Box>
                      </>
                    )}
                    {textLayerPage && (
                      <span ref={setSearchAnchorRef}>
                        <PdfSearchTrigger onClick={() => setSearchOpen(true)} />
                      </span>
                    )}
                    {isLoadingText && (
                      <Typography variant="caption" color="text.secondary">Распознавание текста…</Typography>
                    )}
                    {textError && (
                      <Typography variant="caption" color="warning.main">Текст не распознан</Typography>
                    )}
                  </>
                }
              />
            </Box>
            {isViewPreview && (
              <Alert severity="info" sx={{ mx: 2, mt: 1 }}>
                Просмотр: так документ увидит ученик. Для работы с полями переключитесь на «Заполнить».
              </Alert>
            )}
            <Box ref={textScopeRef} sx={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
              <Box sx={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
              <ImageViewer
                imageUrl={imageUrl}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                fields={currentFields ?? []}
                annotations={currentAnnotations}
                mode={composerMode}
                isStudentPreview={isViewPreview}
                selectedFieldId={isAuthoringMode ? selectedFieldId : null}
                onFieldSelect={setSelectedFieldId}
                onFieldValueChange={() => {}}
                onFieldAdd={handleFieldAdd}
                onFieldDelete={handleFieldDelete}
                onFieldMove={(fieldId, rect) => {
                  if (!isAuthoringMode) return;
                  setFields((currentFieldsRef.current ?? []).map((f) => (f.id === fieldId ? { ...f, rect } : f)));
                }}
                onFieldResize={(fieldId, rect) => {
                  if (!isAuthoringMode) return;
                  setFields((currentFieldsRef.current ?? []).map((f) => (f.id === fieldId ? { ...f, rect } : f)));
                }}
                onTabNavigation={() => {}}
                fillValues={isDesign ? {} : fill.values}
                fillActiveFieldId={isAuthoringMode ? fill.activeFieldId : null}
                onFillFieldValueChange={isAuthoringMode ? fill.setFieldValue : () => {}}
                onFillFieldFocus={isAuthoringMode ? fill.setActiveFieldId : () => {}}
                onFillTabKey={isAuthoringMode ? fill.handleTabKey : () => {}}
                onFillSetFieldRef={isAuthoringMode ? fill.setFieldRef : () => {}}
                onFillClearActiveField={isAuthoringMode ? () => fill.setActiveFieldId(null) : () => {}}
                zoom={zoom}
                designTool={isAuthoringMode ? designTool : 'SELECT'}
                allowDesignAnnotations={isAuthoringMode}
                annotationTool={isAuthoringMode ? annotationTool : 'SELECT'}
                onAnnotationAdd={handleAnnotationCommit}
                onAnnotationUpdate={handleAnnotationUpdate}
                onAnnotationDelete={handleAnnotationDelete}
                placementRequest={isAuthoringMode ? textBoxRequest : null}
                onPlacementCancel={handleTextBoxCancel}
                onTextBoxSelectionChange={handleTextBoxSelectionChange}
                annotationStyles={annotationStyles}
                eraserRadiusPx={eraserRadiusPx}
                textLayerPage={textLayerPage}
                searchHighlights={searchHighlights}
                onOpenAnswerSettings={handleOpenAnswerSettings}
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
            {selection?.text.trim() && (
              <PdfTextSelectionActions
                selection={selection}
                onCopy={handleCopySelection}
                onSearch={handleSearchSelection}
                onClose={handleCloseSelection}
              />
            )}
          </Box>
        )}
      </Box>

      <Dialog open={detectCandidates !== null} onClose={handleConfirmDetectCancel} maxWidth="xs" fullWidth>
        <Box sx={{ p: 3 }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Автоматический поиск полей
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {(detectCandidates?.length ?? 0) > 0
              ? (() => {
                  const textCount = detectCandidates!.filter((f) => f.type === 'TEXT').length;
                  const checkboxCount = detectCandidates!.filter((f) => f.type === 'CHECKBOX').length;
                  const otherCount = detectCandidates!.length - textCount - checkboxCount;
                  const parts = [`текст: ${textCount}`, `флажки: ${checkboxCount}`];
                  if (otherCount > 0) parts.push(`другие: ${otherCount}`);
                  return `Найдено полей: ${detectCandidates!.length} (${parts.join(', ')})`;
                })()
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
    </Dialog>
  );
}

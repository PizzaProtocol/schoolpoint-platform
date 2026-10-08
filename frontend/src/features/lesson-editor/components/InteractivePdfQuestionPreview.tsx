import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Typography, CircularProgress, Alert, Button, Skeleton } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useQuery } from '@tanstack/react-query';
import { pdfjs } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfPage } from '../../pdf-form/components/PdfPage';
import { usePdfExerciseDocuments } from '../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../content-studio/exercises/api/pdfExerciseDocument.api';
import type { EditorMode, PdfExerciseField } from '../../pdf-form/model/types';
import { dtoFieldTypeToFormType } from '../../pdf-form/model/pdfFieldDisplay';
import { usePdfFullscreenStore } from '../model/pdfFullscreenStore';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface InteractivePdfQuestionPreviewProps {
  exerciseId: number | null | undefined;
  questionId: string;
}

function toPdfFields(dtoFields: import('../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseFieldDto[]): PdfExerciseField[] {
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
  }));
}

// [EXP-1] Стабилизация: статические константы вне компонента — одна ссылка на всю жизнь страницы
const STABLE_NOOP: (...args: unknown[]) => void = () => {};
const EMPTY_FILL_VALUES: import('../../pdf-form/model/fillTypes').FillValuesMap = {};
const EMPTY_FIELDS: PdfExerciseField[] = [];
const EMPTY_PAGE_INDICES: number[] = [];

export function InteractivePdfQuestionPreview({ exerciseId, questionId }: InteractivePdfQuestionPreviewProps): ReactNode {
  const { data: documents, isLoading: docsLoading, error: docsError } = usePdfExerciseDocuments(exerciseId ?? null);

  const document = useMemo(
    () => documents?.find((d) => d.questionId === questionId) ?? null,
    [documents, questionId],
  );

  // Fetch PDF binary only when document exists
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

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    if (!arrayBuffer) {
      setPdf(null);
      setPdfError(null);
      return;
    }
    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjs.getDocument> | null = null;
    let activePdf: PDFDocumentProxy | null = null;

    const load = async () => {
      setPdfLoading(true);
      setPdfError(null);
      try {
        // Handle Blob / envelope cases (see PdfQuestionComposer for reference)
        let rawBuffer: ArrayBuffer;
        const unknownBuf = arrayBuffer as unknown;
        if (unknownBuf instanceof ArrayBuffer) {
          rawBuffer = unknownBuf;
        } else if (unknownBuf instanceof Uint8Array) {
          rawBuffer = (unknownBuf as Uint8Array).buffer as ArrayBuffer;
        } else if (unknownBuf instanceof Blob) {
          rawBuffer = await (unknownBuf as Blob).arrayBuffer();
        } else if ((unknownBuf as { data?: unknown })?.data instanceof ArrayBuffer) {
          rawBuffer = (unknownBuf as { data: ArrayBuffer }).data;
        } else {
          rawBuffer = arrayBuffer as unknown as ArrayBuffer;
        }
        const sourceBytes = new Uint8Array(rawBuffer);
        if (sourceBytes.length < 5) throw new Error('PDF is too small');
        const header = String.fromCharCode(...sourceBytes.slice(0, 5));
        if (!header.startsWith('%PDF-')) throw new Error('Invalid PDF header');
        // PDF.js transfers the buffer to the worker (detaches). Copy keeps
        // the React Query cached ArrayBuffer and sourceBytes intact for
        // StrictMode remount / retry / other consumers.
        const pdfData = new Uint8Array(sourceBytes);
        loadingTask = pdfjs.getDocument({ data: pdfData });
        const loaded = await loadingTask.promise;
        if (cancelled) {
          try { (loaded as unknown as { destroy?: () => void }).destroy?.(); } catch { /* ignore */ }
          return;
        }
        activePdf = loaded;
        setPdf(loaded);
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Не удалось загрузить PDF');
          setPdf(null);
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      // Only destroy loadingTask if it never resolved to activePdf.
      // Destroying a completed loadingTask would destroy the document's
      // transport (sendWithPromise null).
      if (loadingTask && !activePdf) {
        try { (loadingTask as unknown as { destroy?: () => Promise<void> }).destroy?.(); } catch { /* ignore */ }
      }
      if (activePdf) {
        // Keep the same PDFDocumentProxy alive while fullscreen is open.
        // The fullscreen store holds a reference to this exact proxy; destroying
        // it here would make sendWithPromise null in <Canvas>.
        const fullscreenPdf = usePdfFullscreenStore.getState().pdf;
        if (fullscreenPdf === activePdf) {
          return;
        }
        try { (activePdf as unknown as { destroy?: () => void }).destroy?.(); } catch { /* ignore */ }
      }
    };
  }, [arrayBuffer]);

  const openFullscreen = usePdfFullscreenStore((s) => s.open);

  const fields = useMemo(() => (document ? toPdfFields(document.fields) : EMPTY_FIELDS), [document]);

  // Stabilized page indices — после успешного pdf.numPages=3 остаётся [0,1,2], не пересоздаётся в [] 
  const effectivePageIndices = useMemo(() => {
    if (!pdf || !document) return EMPTY_PAGE_INDICES;
    const src = document.sourcePageIndices;
    if (src && src.length > 0) return src;
    return Array.from({ length: pdf.numPages }, (_, i) => i);
  }, [pdf, document]);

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
        <Alert severity="error" sx={{ fontSize: '0.8rem' }}>
          Не удалось загрузить данные PDF-документа
        </Alert>
      </Box>
    );
  }

  if (!document) {
    return (
      <Box sx={{ p: 1.5, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>
          PDF-документ не найден
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Вопрос существует, но связанный PDF-документ отсутствует
        </Typography>
      </Box>
    );
  }

  if (fileError || pdfError) {
    return (
      <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Alert severity="error" sx={{ fontSize: '0.8rem' }}>
          {pdfError ?? 'Не удалось загрузить PDF'}
        </Alert>
        <Button size="small" variant="outlined" onClick={() => void refetchFile()} sx={{ alignSelf: 'flex-start' }}>
          Повторить
        </Button>
      </Box>
    );
  }

  // Стабильный lifecycle: после успешного pdf → рендерим страницы, не скрываем их при фоновом fileFetching
  if (!pdf) {
    if (fileLoading || fileFetching || pdfLoading) {
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, p: 2 }}>
          <CircularProgress size={20} />
          <Typography variant="caption" color="text.secondary">
            Загрузка PDF...
          </Typography>
          <Skeleton variant="rectangular" height={160} width="100%" sx={{ borderRadius: 1 }} />
        </Box>
      );
    }
    return (
      <Box sx={{ p: 1.5, textAlign: 'center' }}>
        <Typography variant="caption" color="text.secondary">
          PDF не загружен
        </Typography>
      </Box>
    );
  }

  const mode: EditorMode = 'VIEW';
  const pageCount = effectivePageIndices.length > 0 ? effectivePageIndices.length : pdf.numPages;
  const firstPageIndex = effectivePageIndices[0] ?? 0;

  return (
    <>
      <Box
        sx={{
          borderTop: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Preview — only first page, compact */}
        <Box
          sx={{
            bgcolor: '#f8fafc',
            p: 1.25,
            overflow: 'hidden',
            maxHeight: 380,
            display: 'flex',
            justifyContent: 'center',
            '& canvas': { maxWidth: '100%', height: 'auto' },
          }}
        >
          {effectivePageIndices.length === 0 ? (
            <Typography variant="caption" color="text.secondary" sx={{ py: 2 }}>
              Нет страниц для отображения
            </Typography>
          ) : (
            <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
              <PdfPage
                pdf={pdf}
                pageIndex={firstPageIndex}
                fields={fields}
                mode={mode}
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

        {/* Footer metadata + primary action */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            px: 1.75,
            py: 1.25,
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
            {pageCount} {pageCount === 1 ? 'страница' : pageCount < 5 ? 'страницы' : 'страниц'} • {fields.length} {fields.length === 1 ? 'поле' : fields.length < 5 ? 'поля' : 'полей'}
          </Typography>
          <Button
            size="small"
            variant="contained"
            color="primary"
            endIcon={<OpenInNewIcon fontSize="small" />}
            onClick={() => {
              if (pdf && document && exerciseId) openFullscreen({ pdf, pdfDocument: document, exerciseId });
            }}
            disabled={!pdf}
            aria-label="Открыть PDF"
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 1.5, px: 1.5 }}
          >
            Открыть PDF
          </Button>
        </Box>
      </Box>
    </>
  );
}

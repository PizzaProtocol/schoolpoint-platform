import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Dialog,
  AppBar,
  Toolbar,
  IconButton,
  Typography,
  Button,
  Box,
  CircularProgress,
  Alert,
  Chip,
  Tabs,
  Tab,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import { usePdfDocument } from '../../../pdf-form/hooks/usePdfDocument';
import { PdfViewer } from '../../../pdf-form/components/PdfViewer';
import { usePdfNightMode } from '../../../pdf-form/hooks/usePdfNightMode';
import { PdfShellThemeProvider } from '../../../pdf-form/components/PdfShellThemeProvider';
import { ImageViewer } from '../../../pdf-form/components/ImageViewer';
import { usePdfFormFill } from '../../../pdf-form/hooks/usePdfFormFill';
import { pdfExerciseDocumentApi, type PdfExerciseAnswerResult } from '../api/pdfExerciseDocument.api';
import {
  useStudentPdfDocuments,
  useSubmitPdfAnswers,
  mapStudentDocumentToFormFields,
  buildSubmitAnswers,
} from '../hooks/usePdfExerciseSolve';

export interface ExerciseSolverDialogProps {
  open: boolean;
  onClose: () => void;
  exerciseId: number;
  /** True → preview inside /edit (DRAFT): submit hidden, answers stay local. */
  previewOnly?: boolean;
}

function toArrayBuffer(data: unknown): ArrayBuffer | null {
  if (data instanceof ArrayBuffer) return data;
  if (data instanceof Uint8Array) return data.buffer as ArrayBuffer;
  return null;
}

export function ExerciseSolverDialog({
  open,
  onClose,
  exerciseId,
  previewOnly = false,
}: ExerciseSolverDialogProps): React.JSX.Element {
  const { data: documents, isLoading, error } = useStudentPdfDocuments(open ? exerciseId : null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [result, setResult] = useState<PdfExerciseAnswerResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { pdf, isLoading: isLoadingPdf, error: pdfError, loadDocument, resetDocument } = usePdfDocument();
  // Page night mode (Phase 3): follows the stored preference, no switcher on
  // this toolbar-less surface. FILL runtime and answers untouched.
  const pdfNight = usePdfNightMode();
  const submitMutation = useSubmitPdfAnswers(exerciseId);

  const selectedDoc = useMemo(
    () => documents?.find((d) => d.id === selectedDocId) ?? documents?.[0] ?? null,
    [documents, selectedDocId],
  );

  useEffect(() => {
    if (open) {
      setSelectedDocId(null);
      setResult(null);
      setSubmitError(null);
    }
  }, [open, exerciseId]);

  useEffect(() => {
    setResult(null);
    setSubmitError(null);
  }, [selectedDoc?.id]);

  const formFields = useMemo(
    () => (selectedDoc ? mapStudentDocumentToFormFields(selectedDoc) : []),
    [selectedDoc],
  );

  const fill = usePdfFormFill({ fields: formFields });

  const isImage = (selectedDoc?.sourceType ?? 'PDF').toUpperCase() === 'IMAGE';

  // Download file bytes for the selected document and expose as object URL (IMAGE)
  // or pdf.js proxy (PDF).
  useEffect(() => {
    if (!open || !selectedDoc) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      setIsLoadingFile(true);
      setFileError(null);
      setFileUrl(null);
      resetDocument();
      try {
        const data = await pdfExerciseDocumentApi.downloadFile(exerciseId, selectedDoc.id);
        if (cancelled) return;
        if (data instanceof Blob) {
          objectUrl = URL.createObjectURL(data);
          if (isImage) {
            setFileUrl(objectUrl);
          } else {
            await loadDocument(await (data as Blob).arrayBuffer());
          }
          return;
        }
        const buffer = toArrayBuffer(data);
        if (!buffer) {
          setFileError('Не удалось прочитать файл документа');
          return;
        }
        if (isImage) {
          const bytes = new Uint8Array(buffer);
          const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' });
          objectUrl = URL.createObjectURL(blob);
          setFileUrl(objectUrl);
        } else {
          await loadDocument(buffer);
        }
      } catch (err) {
        if (!cancelled) setFileError(err instanceof Error ? err.message : 'Ошибка загрузки файла');
      } finally {
        if (!cancelled) setIsLoadingFile(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exerciseId, selectedDoc?.id, isImage]);

  const gradableCount = useMemo(
    () => selectedDoc?.fields.filter((f) => !f.readOnly).length ?? 0,
    [selectedDoc],
  );

  const handleSubmit = useCallback(async () => {
    if (!selectedDoc || previewOnly) return;
    setSubmitError(null);
    const answers = buildSubmitAnswers(selectedDoc, fill.values);
    try {
      const res = await submitMutation.mutateAsync({ documentId: selectedDoc.id, answers });
      setResult(res);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Ошибка отправки ответов');
    }
  }, [selectedDoc, previewOnly, fill.values, submitMutation]);

  const noop = useCallback(() => {}, []);

  const resultByField = result?.fieldStatuses ?? null;

  return (
    <Dialog fullScreen open={open} onClose={onClose}>
      <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
        <Toolbar sx={{ gap: 1, minHeight: 56 }}>
          <IconButton edge="start" onClick={onClose} aria-label="Закрыть режим заполнения" size="small">
            <CloseIcon fontSize="small" />
          </IconButton>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, flex: 1 }}>
            {previewOnly ? 'Режим заполнения — предпросмотр' : 'Режим заполнения — решение'}
          </Typography>
          {!previewOnly && selectedDoc && gradableCount > 0 && (
            <Button
              size="small"
              variant="contained"
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
            >
              {submitMutation.isPending ? 'Отправка…' : 'Отправить ответы'}
            </Button>
          )}
          <Button size="small" variant="outlined" onClick={onClose}>
            {previewOnly ? 'К дизайну' : 'Закрыть'}
          </Button>
        </Toolbar>
        {documents && documents.length > 1 && (
          <Tabs
            value={selectedDoc?.id ?? false}
            onChange={(_e, v: string) => setSelectedDocId(v)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ px: 1 }}
          >
            {documents.map((d) => (
              <Tab key={d.id} value={d.id} label={d.title || d.id.slice(0, 8)} />
            ))}
          </Tabs>
        )}
      </AppBar>

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', bgcolor: 'background.default', overflow: 'hidden' }}>
        {previewOnly && (
          <Alert severity="info" sx={{ m: 2, mb: 0 }}>
            Предпросмотр: ввод и чекбоксы работают локально, ответы не сохраняются. Для проверки опубликуйте упражнение.
          </Alert>
        )}

        {isLoading && (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">Загрузка документов…</Typography>
          </Box>
        )}

        {error && (
          <Box sx={{ p: 2 }}>
            <Alert severity="error">Не удалось загрузить документы для решения.</Alert>
          </Box>
        )}

        {!isLoading && !error && documents?.length === 0 && (
          <Box sx={{ p: 3 }}>
            <Alert severity="warning">В упражнении нет интерактивных документов.</Alert>
          </Box>
        )}

        {submitError && (
          <Box sx={{ px: 2, pt: 2 }}>
            <Alert severity="error">{submitError}</Alert>
          </Box>
        )}

        {result && (
          <Box sx={{ px: 2, pt: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Alert severity={result.correct == null ? 'info' : result.correct ? 'success' : 'warning'}>
              {result.evaluationStatus === 'NOT_EVALUATED'
                ? 'Ответы сохранены, эталонов для проверки нет.'
                : `Проверено: ${result.earnedPoints ?? 0} из ${result.maxPoints} баллов.`}
            </Alert>
            {resultByField && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {Object.entries(resultByField).map(([fieldId, status]) => (
                  <Chip
                    key={fieldId}
                    size="small"
                    icon={
                      status === 'CORRECT' ? <CheckCircleIcon /> : status === 'INCORRECT' ? <CancelIcon /> : <RemoveCircleOutlineIcon />
                    }
                    label={`${fieldId.slice(0, 8)}: ${status === 'CORRECT' ? 'верно' : status === 'INCORRECT' ? 'неверно' : 'без эталона'}`}
                    color={status === 'CORRECT' ? 'success' : status === 'INCORRECT' ? 'error' : 'default'}
                    variant={status === 'NOT_EVALUATED' ? 'outlined' : 'filled'}
                  />
                ))}
              </Box>
            )}
          </Box>
        )}

        {(isLoadingFile || isLoadingPdf) && (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">Загрузка файла…</Typography>
          </Box>
        )}

        {(fileError || pdfError) && (
          <Box sx={{ p: 2 }}>
            <Alert severity="error">{fileError ?? pdfError}</Alert>
          </Box>
        )}

        {selectedDoc && !isLoadingFile && !isLoadingPdf && !(fileError || pdfError) && (
          // Scoped PDF shell theme (Phase 2): the viewer surface follows the
          // stored PDF preference (system/light/dark) with accent + ruRU, no
          // switcher here (toolbar-less surface). Header, tabs, alerts and
          // submit stay in the app theme; FILL runtime and answers untouched.
          <PdfShellThemeProvider>
          <Box sx={{ flex: 1, overflow: 'hidden', p: 2 }}>
            {!isImage && pdf && (
              <PdfViewer
                pdf={pdf}
                fields={formFields}
                mode="FILL"
                selectedFieldId={null}
                sourcePageIndices={selectedDoc.sourcePageIndices}
                currentPageIndex={0}
                onFieldSelect={noop}
                onFieldValueChange={noop}
                onFieldAdd={noop}
                onFieldDelete={noop}
                onFieldMove={noop}
                onFieldResize={noop}
                onTabNavigation={noop}
                fillValues={fill.values}
                fillActiveFieldId={fill.activeFieldId}
                onFillFieldValueChange={fill.setFieldValue}
                onFillFieldFocus={fill.setActiveFieldId}
                onFillTabKey={fill.handleTabKey}
                onFillSetFieldRef={fill.setFieldRef}
                onFillClearActiveField={() => fill.setActiveFieldId(null)}
                isStudentPreview
                nightMode={pdfNight.enabled}
              />
            )}
            {isImage && fileUrl && (
              <ImageViewer
                imageUrl={fileUrl}
                imageWidth={selectedDoc.imageWidth ?? 800}
                imageHeight={selectedDoc.imageHeight ?? 600}
                fields={formFields}
                mode="FILL"
                selectedFieldId={null}
                onFieldSelect={noop}
                onFieldValueChange={noop}
                onFieldAdd={noop}
                onFieldDelete={noop}
                onFieldMove={noop}
                onFieldResize={noop}
                onTabNavigation={noop}
                fillValues={fill.values}
                fillActiveFieldId={fill.activeFieldId}
                onFillFieldValueChange={fill.setFieldValue}
                onFillFieldFocus={fill.setActiveFieldId}
                onFillTabKey={fill.handleTabKey}
                onFillSetFieldRef={fill.setFieldRef}
                onFillClearActiveField={() => fill.setActiveFieldId(null)}
                isStudentPreview
              />
            )}
          </Box>
          </PdfShellThemeProvider>
        )}
      </Box>
    </Dialog>
  );
}

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Button,
  Checkbox,
  Typography,
  CircularProgress,
  Alert,
  FormControlLabel,
} from '@mui/material';
import { pdfjs } from 'react-pdf';
import { Page } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface AddPagesDialogProps {
  open: boolean;
  onClose: () => void;
  pdfBytes: ArrayBuffer | null;
  onConfirm: (selectedIndices: number[]) => void;
  isMerging?: boolean;
}

export function AddPagesDialog({
  open,
  onClose,
  pdfBytes,
  onConfirm,
  isMerging = false,
}: AddPagesDialogProps): React.JSX.Element {
  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  // Load PDF proxy for thumbnails when bytes change
  useEffect(() => {
    if (!open || !pdfBytes) {
      setPdfProxy(null);
      setSelected(new Set());
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjs.getDocument> | null = null;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      setPdfProxy(null);
      try {
        const bytes = new Uint8Array(pdfBytes.slice(0));
        loadingTask = pdfjs.getDocument({ data: bytes });
        const doc = (await loadingTask.promise) as unknown as PDFDocumentProxy;
        if (cancelled) {
          try { (doc as unknown as { destroy: () => void }).destroy?.(); } catch {}
          return;
        }
        setPdfProxy(doc);
        // default all pages selected
        const count = doc.numPages;
        setSelected(new Set(Array.from({ length: count }, (_, i) => i)));
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Не удалось загрузить PDF');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (loadingTask && typeof (loadingTask as unknown as { destroy?: () => void }).destroy === 'function') {
        try { (loadingTask as unknown as { destroy: () => void }).destroy?.(); } catch {}
      }
      if (pdfProxy) {
        try { (pdfProxy as unknown as { destroy: () => void }).destroy?.(); } catch {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pdfBytes]);

  // Cleanup on close
  useEffect(() => {
    if (!open && pdfProxy) {
      try { (pdfProxy as unknown as { destroy: () => void }).destroy?.(); } catch {}
      setPdfProxy(null);
    }
  }, [open, pdfProxy]);

  const pageCount = pdfProxy?.numPages ?? 0;

  const allSelected = useMemo(() => {
    if (pageCount === 0) return false;
    return selected.size === pageCount;
  }, [selected, pageCount]);

  const togglePage = useCallback((idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(Array.from({ length: pageCount }, (_, i) => i)));
    }
  }, [allSelected, pageCount]);

  const handleConfirm = useCallback(() => {
    const sorted = Array.from(selected).sort((a, b) => a - b);
    onConfirm(sorted);
  }, [selected, onConfirm]);

  const handleClose = useCallback(() => {
    if (isMerging) return;
    onClose();
  }, [isMerging, onClose]);

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle sx={{ fontWeight: 600, pr: 6 }}>Добавить страницы</DialogTitle>
      <DialogContent dividers sx={{ p: 2 }}>
        {isLoading && (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 6, gap: 2 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">Загрузка PDF…</Typography>
          </Box>
        )}

        {loadError && (
          <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>
        )}

        {!isLoading && !loadError && pdfProxy && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Выберите страницы для добавления в конец документа. По умолчанию выбраны все.
              </Typography>
              <FormControlLabel
                control={<Checkbox checked={allSelected} onChange={toggleAll} size="small" />}
                label={<Typography variant="body2">{allSelected ? 'Снять все' : 'Выбрать все'}</Typography>}
              />
            </Box>

            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              Выбрано: {selected.size} из {pageCount}
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                gap: 2,
              }}
            >
              {Array.from({ length: pageCount }, (_, idx) => {
                const isChecked = selected.has(idx);
                return (
                  <Box
                    key={idx}
                    onClick={() => togglePage(idx)}
                    sx={{
                      border: '1px solid',
                      borderColor: isChecked ? 'primary.main' : 'divider',
                      borderRadius: 1.5,
                      overflow: 'hidden',
                      bgcolor: isChecked ? 'action.selected' : 'background.paper',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      transition: 'border-color 120ms, background 120ms',
                      '&:hover': { borderColor: isChecked ? 'primary.dark' : 'text.secondary' },
                    }}
                  >
                    <Box
                      sx={{
                        flex: 1,
                        bgcolor: 'grey.50',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: 180,
                        overflow: 'hidden',
                        position: 'relative',
                      }}
                    >
                      <Page
                        pdf={pdfProxy}
                        pageNumber={idx + 1}
                        width={150}
                        renderAnnotationLayer={false}
                        renderTextLayer={false}
                        loading={
                          <Box sx={{ p: 2 }}><CircularProgress size={20} /></Box>
                        }
                      />
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                      <Checkbox
                        checked={isChecked}
                        onChange={() => togglePage(idx)}
                        onClick={(e) => e.stopPropagation()}
                        size="small"
                        sx={{ p: 0.5 }}
                      />
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>Стр. {idx + 1}</Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>

            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
              Новые страницы будут добавлены в конец документа. Существующие поля сохранятся на своих местах.
            </Typography>
          </>
        )}

        {!isLoading && !loadError && !pdfProxy && !pdfBytes && (
          <Typography variant="body2" color="text.secondary">Нет данных для отображения.</Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={handleClose} disabled={isMerging} color="inherit">
          Отмена
        </Button>
        <Button
          onClick={handleConfirm}
          disabled={selected.size === 0 || isLoading || !!loadError || isMerging}
          variant="contained"
        >
          {isMerging ? <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} /> : null}
          Добавить страницы{selected.size > 0 ? ` (${selected.size})` : ''}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

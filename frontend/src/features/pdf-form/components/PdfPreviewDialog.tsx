import React from 'react';
import {
  Dialog,
  AppBar,
  Toolbar,
  IconButton,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Button,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';

interface PdfPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  previewUrl: string | null;
  isGenerating: boolean;
  error: string | null;
  onDownload?: () => void;
}

export function PdfPreviewDialog({
  open,
  onClose,
  previewUrl,
  isGenerating,
  error,
  onDownload,
}: PdfPreviewDialogProps): React.JSX.Element {
  return (
    <Dialog fullScreen open={open} onClose={onClose}>
      <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
        <Toolbar sx={{ gap: 1, minHeight: 56 }}>
          <IconButton edge="start" onClick={onClose} aria-label="Закрыть предпросмотр" size="small">
            <CloseIcon fontSize="small" />
          </IconButton>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, flex: 1 }}>
            Предпросмотр PDF
          </Typography>
          {previewUrl && onDownload && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<DownloadIcon fontSize="small" />}
              onClick={onDownload}
            >
              Скачать
            </Button>
          )}
          <Button size="small" variant="contained" onClick={onClose}>
            Закрыть
          </Button>
        </Toolbar>
      </AppBar>

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', bgcolor: 'grey.100', overflow: 'hidden' }}>
        {isGenerating && (
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, p: 3 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">Генерация предпросмотра…</Typography>
          </Box>
        )}

        {error && (
          <Box sx={{ p: 2 }}>
            <Alert severity="error">{error}</Alert>
          </Box>
        )}

        {!isGenerating && !error && previewUrl && (
          <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', p: { xs: 1, md: 2 } }}>
            {/* iframe для отображения PDF */}
            <Box
              component="iframe"
              src={previewUrl}
              title="PDF Preview"
              sx={{
                flex: 1,
                width: '100%',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                bgcolor: 'white',
              }}
            />
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, textAlign: 'center' }}>
              Предпросмотр показывает сглаженный PDF — так задание увидит ученик. Интерактивные поля встроены в содержимое страницы.
            </Typography>
          </Box>
        )}

        {!isGenerating && !error && !previewUrl && (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
            <Typography variant="body2" color="text.secondary">Нет данных для предпросмотра.</Typography>
          </Box>
        )}
      </Box>
    </Dialog>
  );
}

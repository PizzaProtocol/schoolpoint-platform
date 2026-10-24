import { Dialog } from '@mui/material';
import { usePdfFullscreenStore } from '../model/pdfFullscreenStore';
import { InteractivePdfFullscreenEditor } from '../../pdf-form/components/InteractivePdfFullscreenEditor';
import { PdfShellThemeProvider } from '../../pdf-form/components/PdfShellThemeProvider';

export function PdfFullscreenPortal(): React.JSX.Element | null {
  const { isOpen, pdf, pdfDocument, exerciseId, close } = usePdfFullscreenStore();

  if (!isOpen || !pdf || !pdfDocument || exerciseId == null) return null;

  // The fullscreen dialog is a single PDF interface: the scoped shell theme
  // wraps the whole Dialog (paper + content follow the stored PDF preference
  // with accent + ruRU, no seam), while the app theme and other dialogs are
  // untouched. Open state lives in the store above the provider, so wrapping
  // never resets fullscreen transitions or the editor runtime inside.
  return (
    <PdfShellThemeProvider>
      <Dialog fullScreen open={isOpen} onClose={close} sx={{ '& .MuiDialog-paper': { bgcolor: 'background.default' } }}>
        <InteractivePdfFullscreenEditor pdf={pdf} pdfDocument={pdfDocument} exerciseId={exerciseId} onClose={close} />
      </Dialog>
    </PdfShellThemeProvider>
  );
}

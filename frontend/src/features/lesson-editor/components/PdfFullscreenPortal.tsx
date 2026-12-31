import { Dialog } from '@mui/material';
import { usePdfFullscreenStore } from '../model/pdfFullscreenStore';
import { InteractivePdfFullscreenEditor } from '../../pdf-form/components/InteractivePdfFullscreenEditor';
import { PdfShellThemeProvider } from '../../pdf-form/components/PdfShellThemeProvider';

export function PdfFullscreenPortal(): React.JSX.Element | null {
  // Live per-field selectors: audio updates from the card / fullscreen picker
  // (updateAudio) re-render the open viewer immediately without remounting.
  const isOpen = usePdfFullscreenStore((s) => s.isOpen);
  const pdf = usePdfFullscreenStore((s) => s.pdf);
  const pdfDocument = usePdfFullscreenStore((s) => s.pdfDocument);
  const exerciseId = usePdfFullscreenStore((s) => s.exerciseId);
  const close = usePdfFullscreenStore((s) => s.close);
  const audioAssetId = usePdfFullscreenStore((s) => s.audioAssetId);
  const audioTitle = usePdfFullscreenStore((s) => s.audioTitle);
  const readOnly = usePdfFullscreenStore((s) => s.readOnly);
  const lessonId = usePdfFullscreenStore((s) => s.lessonId);
  const onAttachAudio = usePdfFullscreenStore((s) => s.onAttachAudio);

  if (!isOpen || !pdf || !pdfDocument || exerciseId == null) return null;

  // The fullscreen dialog is a single PDF interface: the scoped shell theme
  // wraps the whole Dialog (paper + content follow the stored PDF preference
  // with accent + ruRU, no seam), while the app theme and other dialogs are
  // untouched. Open state lives in the store above the provider, so wrapping
  // never resets fullscreen transitions or the editor runtime inside.
  return (
    <PdfShellThemeProvider>
      <Dialog fullScreen open={isOpen} onClose={close} sx={{ '& .MuiDialog-paper': { bgcolor: 'background.default' } }}>
        <InteractivePdfFullscreenEditor
          pdf={pdf}
          pdfDocument={pdfDocument}
          exerciseId={exerciseId}
          onClose={close}
          audioAssetId={audioAssetId}
          audioTitle={audioTitle}
          readOnly={readOnly}
          lessonId={lessonId}
          onAttachAudio={onAttachAudio ?? undefined}
        />
      </Dialog>
    </PdfShellThemeProvider>
  );
}

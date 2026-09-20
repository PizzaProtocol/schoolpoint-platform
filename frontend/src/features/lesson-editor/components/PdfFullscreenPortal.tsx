import { Dialog } from '@mui/material';
import { usePdfFullscreenStore } from '../model/pdfFullscreenStore';
import { InteractivePdfFullscreenEditor } from '../../pdf-form/components/InteractivePdfFullscreenEditor';

export function PdfFullscreenPortal(): React.JSX.Element | null {
  const { isOpen, pdf, pdfDocument, exerciseId, close } = usePdfFullscreenStore();

  if (!isOpen || !pdf || !pdfDocument || exerciseId == null) return null;

  return (
    <Dialog fullScreen open={isOpen} onClose={close} sx={{ '& .MuiDialog-paper': { bgcolor: 'background.default' } }}>
      <InteractivePdfFullscreenEditor pdf={pdf} pdfDocument={pdfDocument} exerciseId={exerciseId} onClose={close} />
    </Dialog>
  );
}

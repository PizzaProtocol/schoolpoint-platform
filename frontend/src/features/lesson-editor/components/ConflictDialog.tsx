import type { ReactNode } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { WarningAmber as WarningIcon } from '@mui/icons-material';
import type { ConflictInfo } from '../hooks/useLessonAutosave';

interface ConflictDialogProps {
  open: boolean;
  conflict: ConflictInfo | null;
  onLoadServer: () => void;
  onKeepMine: () => void;
}

/**
 * 409 conflict resolution. No silent overwrite: the user explicitly picks
 * which copy of the document remains in the editor.
 */
export function ConflictDialog({ open, conflict, onLoadServer, onKeepMine }: ConflictDialogProps): ReactNode {
  return (
    <Dialog open={open} onClose={onKeepMine} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <WarningIcon color="warning" />
        Не удалось сохранить изменения
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Документ был изменён в другой вкладке или другим пользователем.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {conflict?.serverDocumentVersion != null
            ? `Текущая версия на сервере: ${conflict.serverDocumentVersion}.`
            : 'Выберите, какая версия документа останется в редакторе.'}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onKeepMine} variant="outlined">
          Остаться с моими изменениями
        </Button>
        <Button onClick={onLoadServer} variant="contained" color="primary">
          Загрузить актуальную версию
        </Button>
      </DialogActions>
    </Dialog>
  );
}
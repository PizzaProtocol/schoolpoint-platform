import type { ReactNode } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';

interface UnsavedChangesDialogProps {
  open: boolean;
  /** Save in flight — buttons disabled, dialog cannot be dismissed. */
  busy: boolean;
  /** Last save attempt failed (shown under the description). */
  error: string | null;
  onSaveAndExit: () => void;
  onDiscardAndExit: () => void;
  onCancel: () => void;
}

/**
 * Navigation guard dialog: shown when leaving the editor with unsaved
 * changes. "Сохранить и выйти" awaits the save and only then navigates;
 * "Выйти без сохранения" requires explicit confirmation that the changes
 * will be lost; "Отмена" stays in the editor.
 */
export function UnsavedChangesDialog({
  open,
  busy,
  error,
  onSaveAndExit,
  onDiscardAndExit,
  onCancel,
}: UnsavedChangesDialogProps): ReactNode {
  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel}>
      <DialogTitle>Сохранить изменения?</DialogTitle>
      <DialogContent>
        <DialogContentText>У вас есть несохранённые изменения в уроке.</DialogContentText>
        {error != null && (
          <DialogContentText sx={{ color: 'error.main', mt: 1 }}>{error}</DialogContentText>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>
          Отмена
        </Button>
        <Button onClick={onDiscardAndExit} color="error" disabled={busy}>
          Выйти без сохранения
        </Button>
        <Button onClick={onSaveAndExit} variant="contained" disabled={busy} autoFocus>
          Сохранить и выйти
        </Button>
      </DialogActions>
    </Dialog>
  );
}
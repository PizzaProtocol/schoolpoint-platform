import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Typography, Button, CircularProgress } from '@mui/material';

interface NavigationGuardDialogProps {
  open: boolean;
  onApply: () => void;
  onDiscard: () => void;
  onCancel: () => void;
  applying: boolean;
}

export const NavigationGuardDialog: React.FC<NavigationGuardDialogProps> = ({ open, onApply, onDiscard, onCancel, applying }) => (
  <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
    <DialogTitle sx={{ fontSize: '1rem', fontWeight: 600 }}>Контекст не применен</DialogTitle>
    <DialogContent>
      <Typography variant="body2" color="text.secondary">
        Контекст был изменен, но не применен. Применить изменения перед переходом?
      </Typography>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onCancel} size="small" sx={{ fontSize: '0.75rem' }}>Отмена</Button>
      <Button onClick={onDiscard} size="small" sx={{ fontSize: '0.75rem' }}>Не сохранять</Button>
      <Button onClick={onApply} variant="contained" size="small" disabled={applying} sx={{ fontSize: '0.75rem' }}>
        {applying ? <CircularProgress size={13} sx={{ color: 'inherit' }} /> : 'Применить'}
      </Button>
    </DialogActions>
  </Dialog>
);

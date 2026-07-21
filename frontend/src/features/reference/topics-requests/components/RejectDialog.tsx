import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
  loading?: boolean;
}

export const RejectDialog = ({ open, onClose, onReject, loading }: Props) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');

  const handleReject = () => {
    if (!reason.trim()) return;
    onReject(reason.trim());
    setReason('');
  };

  const handleClose = () => {
    setReason('');
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {t('topicProposal.rejectTitle')}
      </DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          label={t('topicProposal.rejectionReason')}
          fullWidth
          multiline
          rows={3}
          required
          sx={{ mt: 1 }}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          {t('common.cancel')}
        </Button>
        <Button
          onClick={handleReject}
          disabled={!reason.trim() || loading}
          variant="contained"
          color="error"
        >
          {t('topicProposal.reject')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

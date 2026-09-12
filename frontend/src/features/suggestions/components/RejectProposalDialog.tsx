import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Box,
  CircularProgress,
} from '@mui/material';
import { useRejectTopicProposal } from '../hooks/useTopicProposals';

interface RejectProposalDialogProps {
  open: boolean;
  onClose: () => void;
  proposalId: number;
  proposalTitle: string;
}

export const RejectProposalDialog: React.FC<RejectProposalDialogProps> = ({
  open,
  onClose,
  proposalId,
  proposalTitle,
}) => {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  const rejectProposal = useRejectTopicProposal();

  const handleSubmit = async () => {
    if (!reason.trim() || reason.trim().length < 5) {
      setReasonError('Причина отклонения должна содержать минимум 5 символов');
      return;
    }
    setReasonError('');

    try {
      await rejectProposal.mutateAsync({
        id: proposalId,
        data: { reviewComment: reason.trim() },
      });
      handleClose();
    } catch {
      // Error is handled by React Query
    }
  };

  const handleClose = () => {
    setReason('');
    setReasonError('');
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>Отклонить предложение: {proposalTitle}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <TextField
            label="Причина отклонения *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={!!reasonError}
            helperText={reasonError}
            multiline
            rows={3}
            fullWidth
            autoFocus
            placeholder="Укажите причину отклонения предложения"
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={rejectProposal.isPending}>
          Отмена
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          color="error"
          disabled={rejectProposal.isPending}
          startIcon={rejectProposal.isPending ? <CircularProgress size={16} /> : undefined}
        >
          Отклонить
        </Button>
      </DialogActions>
    </Dialog>
  );
};

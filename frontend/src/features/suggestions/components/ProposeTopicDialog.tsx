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
import { useCreateTopicProposal } from '../hooks/useTopicProposals';

interface ProposeTopicDialogProps {
  open: boolean;
  onClose: () => void;
  programGradeSubjectId: number;
}

export const ProposeTopicDialog: React.FC<ProposeTopicDialogProps> = ({
  open,
  onClose,
  programGradeSubjectId,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [titleError, setTitleError] = useState('');
  const [reasonError, setReasonError] = useState('');

  const createProposal = useCreateTopicProposal();

  const handleSubmit = async () => {
    let hasError = false;

    if (!title.trim()) {
      setTitleError('Название темы обязательно');
      hasError = true;
    } else {
      setTitleError('');
    }

    if (!reason.trim() || reason.trim().length < 5) {
      setReasonError('Обоснование должно содержать минимум 5 символов');
      hasError = true;
    } else {
      setReasonError('');
    }

    if (hasError) return;

    try {
      await createProposal.mutateAsync({
        programGradeSubjectId,
        title: title.trim(),
        description: description.trim() || undefined,
        reason: reason.trim(),
      });
      handleClose();
    } catch {
      // Error is handled by React Query
    }
  };

  const handleClose = () => {
    setTitle('');
    setDescription('');
    setReason('');
    setTitleError('');
    setReasonError('');
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>Предложение новой темы</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <TextField
            label="Название темы *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={!!titleError}
            helperText={titleError}
            fullWidth
            autoFocus
          />
          <TextField
            label="Описание"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            multiline
            rows={3}
            fullWidth
          />
          <TextField
            label="Обоснование *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={!!reasonError}
            helperText={reasonError}
            multiline
            rows={3}
            fullWidth
            placeholder="Опишите, почему эта тема должна быть добавлена в программу"
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={createProposal.isPending}>
          Отмена
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={createProposal.isPending}
          startIcon={createProposal.isPending ? <CircularProgress size={16} /> : undefined}
        >
          Отправить предложение
        </Button>
      </DialogActions>
    </Dialog>
  );
};

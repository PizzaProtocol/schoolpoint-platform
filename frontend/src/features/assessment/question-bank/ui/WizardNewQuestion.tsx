import React, { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography, Stack } from '@mui/material';
import { QuestionType } from '../../core/enums';

type WizardStep = 'activity' | 'type' | 'confirm';

interface WizardNewQuestionProps {
  open: boolean;
  onClose: () => void;
  onCreate: (activityId: number, questionType: QuestionType) => void;
}

const TYPE_OPTIONS = [
  { value: QuestionType.SINGLE_CHOICE, label: 'Single Choice', desc: 'One correct answer from multiple options' },
  { value: QuestionType.MULTIPLE_CHOICE, label: 'Multiple Choice', desc: 'Multiple correct answers' },
  { value: QuestionType.TRUE_FALSE, label: 'True / False', desc: 'True or false statement' },
  { value: QuestionType.SHORT_TEXT, label: 'Short Text', desc: 'Brief written answer' },
  { value: QuestionType.NUMBER, label: 'Number', desc: 'Numeric answer' },
];

export const WizardNewQuestion: React.FC<WizardNewQuestionProps> = ({ open, onClose, onCreate }) => {
  const [step, setStep] = useState<WizardStep>('activity');
  const [activityId, setActivityId] = useState<number | null>(null);
  const [questionType, setQuestionType] = useState<QuestionType>(QuestionType.SINGLE_CHOICE);

  const handleNext = () => {
    if (step === 'activity' && activityId) setStep('type');
    else if (step === 'type') setStep('confirm');
  };

  const handleCreate = () => {
    if (activityId) onCreate(activityId, questionType);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, pb: 1 }}>
        {step === 'activity' && 'Step 1: Select Activity'}
        {step === 'type' && 'Step 2: Select Question Type'}
        {step === 'confirm' && 'Step 3: Create Question'}
      </DialogTitle>

      <DialogContent>
        <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
          {(['activity', 'type', 'confirm'] as const).map((s, i) => (
            <Box key={s} sx={{ flex: 1, height: 3, borderRadius: 1.5, bgcolor: step === s ? 'primary.main' : ['activity', 'type'].includes(step) && i < ['activity', 'type', 'confirm'].indexOf(step) ? 'primary.light' : 'action.disabledBackground' }} />
          ))}
        </Box>

        {step === 'activity' && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">Choose where the question will be located.</Typography>
            <TextField size="small" type="number" label="Activity ID *" value={activityId ?? ''}
              onChange={(e) => setActivityId(parseInt(e.target.value, 10) || null)}
              helperText="Enter the Activity ID. The Activity Picker will be available here." />
          </Stack>
        )}

        {step === 'type' && (
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">What type of question do you want to create?</Typography>
            {TYPE_OPTIONS.map((t) => (
              <Box
                key={t.value}
                onClick={() => setQuestionType(t.value)}
                sx={{
                  p: 1.5, borderRadius: 1.5, cursor: 'pointer', border: '2px solid',
                  borderColor: questionType === t.value ? 'primary.main' : 'divider',
                  bgcolor: questionType === t.value ? 'primary.soft' : 'background.paper',
                  transition: 'all 0.15s',
                  '&:hover': { borderColor: 'primary.light' },
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t.label}</Typography>
                <Typography variant="caption" color="text.secondary">{t.desc}</Typography>
              </Box>
            ))}
          </Stack>
        )}

        {step === 'confirm' && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">Review your choices:</Typography>
            <Box sx={{ p: 2, borderRadius: 1.5, bgcolor: 'action.hover' }}>
              <Typography variant="caption" color="text.secondary">Activity ID</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>#{activityId}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>Question Type</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{TYPE_OPTIONS.find((t) => t.value === questionType)?.label ?? questionType}</Typography>
            </Box>
            <Typography variant="body2" color="text.secondary">The editor will open after creation.</Typography>
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={step === 'activity' ? onClose : () => setStep(step === 'type' ? 'activity' : 'type')}>
          {step === 'activity' ? 'Cancel' : 'Back'}
        </Button>
        {step !== 'confirm' ? (
          <Button variant="contained" onClick={handleNext} disabled={step === 'activity' && !activityId}>
            Next
          </Button>
        ) : (
          <Button variant="contained" onClick={handleCreate}>
            Create & Open Editor
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

import React, { useEffect } from 'react';
import { Alert, Autocomplete, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { useClassLetters } from '../hooks/useClassLetters';
import type { CreateClassTemplateRequest } from '../types/classReference';

interface ClassTemplateDialogProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: CreateClassTemplateRequest) => void;
}

export const ClassTemplateDialog: React.FC<ClassTemplateDialogProps> = ({ open, isPending, onClose, onSubmit }) => {
  const { t } = useTranslation();
  const { data: gradeLevels = [] } = useGradeLevels();
  const { data: classLetters = [] } = useClassLetters(true);

  const [gradeLevelId, setGradeLevelId] = React.useState<number | null>(null);
  const [classLetterId, setClassLetterId] = React.useState<number | null>(null);

  useEffect(() => { if (open) { setGradeLevelId(null); setClassLetterId(null); } }, [open]);

  const activeLevels = gradeLevels.filter((gl) => gl.isActive);
  const activeLetters = classLetters.filter((cl) => cl.active);

  const noLevels = activeLevels.length === 0;
  const noLetters = activeLetters.length === 0;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('classReference.createTemplate')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {noLevels ? (
            <Alert severity="warning">{t('classReference.noGradeLevels')}</Alert>
          ) : (
            <Autocomplete
              options={activeLevels}
              getOptionLabel={(o) => o.name}
              onChange={(_, v) => setGradeLevelId(v?.id ?? null)}
              renderInput={(params) => <TextField {...params} size="small" label={t('classReference.templateGradeLevel')} />}
            />
          )}
          {noLetters ? (
            <Alert severity="warning">{t('classReference.noActiveLetters')}</Alert>
          ) : (
            <Autocomplete
              options={activeLetters}
              getOptionLabel={(o) => o.name}
              onChange={(_, v) => setClassLetterId(v?.id ?? null)}
              renderInput={(params) => <TextField {...params} size="small" label={t('classReference.templateClassLetter')} />}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" disabled={!gradeLevelId || !classLetterId || noLevels || noLetters || isPending} onClick={() => gradeLevelId && classLetterId && onSubmit({ gradeLevelId, classLetterId })}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

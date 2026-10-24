import React, { useState, useEffect, useMemo } from 'react';
import {
  Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, Stack, Typography,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { useClassLetters } from '../hooks/useClassLetters';
import type { GenerateTemplatesRequest } from '../types/classReference';

interface GenerateTemplatesDialogProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: GenerateTemplatesRequest) => void;
}

export const GenerateTemplatesDialog: React.FC<GenerateTemplatesDialogProps> = ({ open, isPending, onClose, onSubmit }) => {
  const { t } = useTranslation();
  const { data: gradeLevels = [] } = useGradeLevels();
  const { data: classLetters = [] } = useClassLetters(true);

  const activeLevels = useMemo(() => gradeLevels.filter((gl) => gl.isActive), [gradeLevels]);
  const activeLetters = useMemo(() => classLetters.filter((cl) => cl.active), [classLetters]);

  const [selectedLevelIds, setSelectedLevelIds] = useState<Set<number>>(new Set());
  const [selectedLetterIds, setSelectedLetterIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (open) {
      setSelectedLevelIds(new Set(activeLevels.map((gl) => gl.id)));
      setSelectedLetterIds(new Set(activeLetters.map((cl) => cl.id)));
    }
  }, [open, activeLevels, activeLetters]);

  const allLevelsSelected = selectedLevelIds.size === activeLevels.length;
  const allLettersSelected = selectedLetterIds.size === activeLetters.length;
  const canGenerate = selectedLevelIds.size > 0 && selectedLetterIds.size > 0;

  const toggleLevel = (id: number) => setSelectedLevelIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleLetter = (id: number) => setSelectedLetterIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('classReference.generateTitle')}</DialogTitle>
      <DialogContent>
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{t('classReference.gradeLevelsLabel')}</Typography>
              <Stack direction="row" spacing={0.5}>
                <Button size="small" disabled={allLevelsSelected} onClick={() => setSelectedLevelIds(new Set(activeLevels.map((gl) => gl.id)))}>{t('classReference.selectAll')}</Button>
                <Button size="small" onClick={() => setSelectedLevelIds(new Set())}>{t('classReference.deselectAll')}</Button>
              </Stack>
            </Stack>
            <Box sx={{ maxHeight: 300, overflowY: 'auto' }}>
              {activeLevels.map((gl) => (
                <FormControlLabel
                  key={gl.id}
                  control={<Checkbox checked={selectedLevelIds.has(gl.id)} onChange={() => toggleLevel(gl.id)} size="small" />}
                  label={`${gl.name}`}
                  sx={{ display: 'flex', mx: 0, '& .MuiFormControlLabel-label': { typography: 'body2' } }}
                />
              ))}
            </Box>
          </Grid>
          <Grid item xs={12} md={6}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{t('classReference.classLettersLabel')}</Typography>
              <Stack direction="row" spacing={0.5}>
                <Button size="small" disabled={allLettersSelected} onClick={() => setSelectedLetterIds(new Set(activeLetters.map((cl) => cl.id)))}>{t('classReference.selectAll')}</Button>
                <Button size="small" onClick={() => setSelectedLetterIds(new Set())}>{t('classReference.deselectAll')}</Button>
              </Stack>
            </Stack>
            <Box sx={{ maxHeight: 300, overflowY: 'auto' }}>
              {activeLetters.map((cl) => (
                <FormControlLabel
                  key={cl.id}
                  control={<Checkbox checked={selectedLetterIds.has(cl.id)} onChange={() => toggleLetter(cl.id)} size="small" />}
                  label={`${cl.name} (${cl.code})`}
                  sx={{ display: 'flex', mx: 0, '& .MuiFormControlLabel-label': { typography: 'body2' } }}
                />
              ))}
            </Box>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" disabled={!canGenerate || isPending} onClick={() => onSubmit({ gradeLevelIds: [...selectedLevelIds], classLetterIds: [...selectedLetterIds] })}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('classReference.generateButton')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useProgramsList } from '../../../reference/programs/hooks/usePrograms';
import { useGradeSubjectsByProgram } from '../../../reference/curriculum/hooks/useGradeSubjects';
import type { GradeSubjectResponse } from '../../../reference/curriculum/types/curriculum';
import type { CreateProposalRequest } from '../api/models';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (data: CreateProposalRequest) => void;
  loading?: boolean;
  preselectedSubjectId?: number | null;
}

export const ProposalCreateDialog = ({ open, onClose, onCreate, loading, preselectedSubjectId }: Props) => {
  const { t } = useTranslation();
  const [programId, setProgramId] = useState<number | null>(null);
  const [gradeSubjectId, setGradeSubjectId] = useState<number | null>(preselectedSubjectId ?? null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [comment, setComment] = useState('');

  const { data: programsData } = useProgramsList({ page: 0, size: 100 });
  const programs = programsData?.content ?? [];
  const { data: gradeSubjectsPage } = useGradeSubjectsByProgram(programId);
  const gradeSubjects = gradeSubjectsPage?.content ?? [];

  const isValid = name.trim().length > 0 && (gradeSubjectId ?? 0) > 0;

  const handleSubmit = () => {
    if (!isValid || gradeSubjectId == null) return;
    onCreate({
      name: name.trim(),
      code: code.trim() || undefined,
      description: description.trim() || undefined,
      comment: comment.trim() || undefined,
      curriculumGradeSubjectId: gradeSubjectId,
    });
    handleReset();
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleReset = () => {
    setProgramId(null);
    setGradeSubjectId(preselectedSubjectId ?? null);
    setName('');
    setCode('');
    setDescription('');
    setComment('');
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {t('topicProposal.createTitle')}
      </DialogTitle>
      <DialogContent>
        <FormControl size="small" fullWidth sx={{ mt: 1 }}>
          <InputLabel>{t('topicProposal.program')}</InputLabel>
          <Select
            value={programId ?? ''}
            label={t('topicProposal.program')}
            onChange={(e) => { setProgramId(Number(e.target.value) || null); setGradeSubjectId(null); }}
          >
            <MenuItem value="">—</MenuItem>
            {programs.map((p) => (
              <MenuItem key={p.id} value={p.id}>{p.title}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth sx={{ mt: 2 }} disabled={!programId}>
          <InputLabel>{t('topicProposal.curriculum')}</InputLabel>
          <Select
            value={gradeSubjectId ?? ''}
            label={t('topicProposal.curriculum')}
            onChange={(e) => setGradeSubjectId(Number(e.target.value) || null)}
          >
            <MenuItem value="">—</MenuItem>
            {gradeSubjects.map((gs: GradeSubjectResponse) => (
              <MenuItem key={gs.id} value={gs.id}>{gs.gradeName} — {gs.subjectName}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField label={t('topicProposal.name')} fullWidth required sx={{ mt: 2 }} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label={t('topicProposal.code')} fullWidth sx={{ mt: 2 }} value={code} onChange={(e) => setCode(e.target.value)} />
        <TextField label={t('topicProposal.description')} fullWidth multiline rows={3} sx={{ mt: 2 }} value={description} onChange={(e) => setDescription(e.target.value)} />
        <TextField label={t('topicProposal.comment')} fullWidth multiline rows={2} sx={{ mt: 2 }} value={comment} onChange={(e) => setComment(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>{t('common.cancel')}</Button>
        <Button onClick={handleSubmit} disabled={!isValid || loading} variant="contained">{t('topicProposal.submit')}</Button>
      </DialogActions>
    </Dialog>
  );
};

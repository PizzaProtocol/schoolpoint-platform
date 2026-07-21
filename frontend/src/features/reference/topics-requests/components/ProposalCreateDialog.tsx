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
import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../../../assessment/api/cascadeApi';
import type { CurriculumLookup, CurriculumGradeLookup, CurriculumGradeSubjectLookup } from '../../../assessment/types/cascade';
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
  const [curriculumId, setCurriculumId] = useState<number | null>(null);
  const [gradeId, setGradeId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(preselectedSubjectId ?? null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [comment, setComment] = useState('');

  const { data: programs = [] } = useQuery({
    queryKey: ['programs', 'list'],
    queryFn: () => cascadeApi.programs().then((r) => r.data?.content ?? []),
  });
  const { data: curricula = [] } = useQuery({
    queryKey: ['curricula', programId],
    queryFn: () => cascadeApi.curricula(programId!).then((r) => r.data ?? []),
    enabled: !!programId,
  });
  const { data: grades = [] } = useQuery({
    queryKey: ['grades', curriculumId],
    queryFn: () => cascadeApi.grades(curriculumId!).then((r) => r.data ?? []),
    enabled: !!curriculumId,
  });
  const { data: subjects = [] } = useQuery({
    queryKey: ['subjects', gradeId],
    queryFn: () => cascadeApi.subjects(gradeId!).then((r) => r.data ?? []),
    enabled: !!gradeId,
  });

  const isValid = name.trim().length > 0 && (subjectId ?? 0) > 0;

  const handleSubmit = () => {
    if (!isValid || subjectId == null) return;
    onCreate({
      name: name.trim(),
      code: code.trim() || undefined,
      description: description.trim() || undefined,
      comment: comment.trim() || undefined,
      curriculumGradeSubjectId: subjectId,
    });
    handleReset();
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleReset = () => {
    setProgramId(null);
    setCurriculumId(null);
    setGradeId(null);
    setSubjectId(preselectedSubjectId ?? null);
    setName('');
    setCode('');
    setDescription('');
    setComment('');
  };

  const handleProgramChange = (value: number | null) => {
    setProgramId(value);
    setCurriculumId(null);
    setGradeId(null);
    setSubjectId(null);
  };

  const handleCurriculumChange = (value: number | null) => {
    setCurriculumId(value);
    setGradeId(null);
    setSubjectId(null);
  };

  const handleGradeChange = (value: number | null) => {
    setGradeId(value);
    setSubjectId(null);
  };

  const handleSubjectChange = (value: number | null) => {
    setSubjectId(value);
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
            onChange={(e) => handleProgramChange(Number(e.target.value) || null)}
          >
            <MenuItem value="">—</MenuItem>
            {(programs ?? []).map((p: CurriculumLookup) => (
              <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth sx={{ mt: 2 }} disabled={!programId}>
          <InputLabel>{t('topicProposal.curriculum')}</InputLabel>
          <Select
            value={curriculumId ?? ''}
            label={t('topicProposal.curriculum')}
            onChange={(e) => handleCurriculumChange(Number(e.target.value) || null)}
          >
            <MenuItem value="">—</MenuItem>
            {(curricula ?? []).map((c: CurriculumLookup) => (
              <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth sx={{ mt: 2 }} disabled={!curriculumId}>
          <InputLabel>{t('topicProposal.grade')}</InputLabel>
          <Select
            value={gradeId ?? ''}
            label={t('topicProposal.grade')}
            onChange={(e) => handleGradeChange(Number(e.target.value) || null)}
          >
            <MenuItem value="">—</MenuItem>
            {(grades ?? []).map((g: CurriculumGradeLookup) => (
              <MenuItem key={g.id} value={g.id}>{g.gradeLevelName}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth sx={{ mt: 2 }} disabled={!gradeId}>
          <InputLabel>{t('topicProposal.subject')}</InputLabel>
          <Select
            value={subjectId ?? ''}
            label={t('topicProposal.subject')}
            onChange={(e) => handleSubjectChange(Number(e.target.value) || null)}
          >
            <MenuItem value="">—</MenuItem>
            {(subjects ?? []).map((s: CurriculumGradeSubjectLookup) => (
              <MenuItem key={s.id} value={s.id}>{s.subjectName}</MenuItem>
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

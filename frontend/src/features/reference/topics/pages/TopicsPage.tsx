import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Tab, Tabs, TextField, Typography } from '@mui/material';
import { Add as AddIcon, Search as SearchIcon, Clear as ClearIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { cascadeApi } from '../../../assessment/api/cascadeApi';
import { useTopicsList, useActivateTopic, useDeactivateTopic, useReorderTopics } from '../hooks/useTopicsCrud';
import { TopicsTable } from '../components/TopicsTable';
import { TopicDialog } from '../components/TopicDialog';
import { ProposalCreateDialog } from '../../topics-requests/components/ProposalCreateDialog';
import { MyProposalsTable } from '../../topics-requests/components/MyProposalsTable';
import { usePermissions } from '../../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../../auth/permissions/permission-codes';
import { useCreateProposal } from '../../topics-requests/hooks/useTopicProposals';
import type { CurriculumTopic } from '../types/topics.types';
import type { CreateProposalRequest } from '../../topics-requests/api/models';
import { useQuery } from '@tanstack/react-query';

const DEBOUNCE_MS = 350;

type DialogMode = 'create' | 'edit' | null;

const TopicsTab = {
  Topics: 'topics',
  MyProposals: 'my-proposals',
} as const;

type TopicsTab = (typeof TopicsTab)[keyof typeof TopicsTab];

export const TopicsPage: React.FC = () => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const [tab, setTab] = useState<TopicsTab>(TopicsTab.Topics);
  const [programId, setProgramId] = useState<number | null>(null);
  const [curriculumId, setCurriculumId] = useState<number | null>(null);
  const [gradeId, setGradeId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const [editingTopic, setEditingTopic] = useState<CurriculumTopic | null>(null);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [proposalDialogOpen, setProposalDialogOpen] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    timerRef.current = setTimeout(() => setDebouncedSearch(searchText), DEBOUNCE_MS);
    return () => clearTimeout(timerRef.current ?? undefined);
  }, [searchText]);

  const { data: programs } = useQuery({ queryKey: ['programs', 'list'], queryFn: () => cascadeApi.programs().then((r) => r.data?.content ?? []) });
  const { data: curricula } = useQuery({ queryKey: ['curricula', programId], queryFn: () => cascadeApi.curricula(programId!).then((r) => r.data ?? []), enabled: !!programId });
  const { data: grades } = useQuery({ queryKey: ['grades', curriculumId], queryFn: () => cascadeApi.grades(curriculumId!).then((r) => r.data ?? []), enabled: curriculumId != null });
  const { data: subjects } = useQuery({ queryKey: ['subjects', gradeId], queryFn: () => cascadeApi.subjects(gradeId!).then((r) => r.data ?? []), enabled: !!gradeId });

  const { data: topics, isLoading } = useTopicsList(subjectId);
  const activateMutation = useActivateTopic(subjectId ?? 0);
  const deactivateMutation = useDeactivateTopic(subjectId ?? 0);
  const reorderMutation = useReorderTopics(subjectId ?? 0);

  const createProposalMutation = useCreateProposal();

  const canViewTopics = hasPermission('PROGRAM_CURRICULUM_VIEW');
  const canCreate = hasPermission('PROGRAM_CURRICULUM_CREATE');
  const canPropose = hasPermission('PROGRAM_CURRICULUM_REQUEST_CREATE');
  const canModerate = hasPermission(PermissionCode.PROGRAM_CURRICULUM_REQUEST_MODERATE);
  const canOpenTopicsTab = canViewTopics || canPropose;

  const filteredTopics = useMemo(() => {
    if (!topics) return [];
    if (!debouncedSearch) return topics;
    const q = debouncedSearch.toLowerCase();
    return topics.filter((t) => t.name.toLowerCase().includes(q));
  }, [topics, debouncedSearch]);

  const handleCreate = useCallback(() => {
    setEditingTopic(null);
    setDialogMode('create');
  }, []);

  const handleEdit = useCallback((topic: CurriculumTopic) => {
    setEditingTopic(topic);
    setDialogMode('edit');
  }, []);

  const handleMoveUp = useCallback((topic: CurriculumTopic) => {
    if (!topics || !subjectId) return;
    const idx = topics.indexOf(topic);
    if (idx <= 0) return;
    const reordered = topics.map((t, i) => ({
      id: t.id,
      sortOrder: i === idx ? topics[idx - 1].sortOrder : i === idx - 1 ? topics[idx].sortOrder : t.sortOrder,
    }));
    reorderMutation.mutate(reordered);
  }, [topics, subjectId, reorderMutation]);

  const handleMoveDown = useCallback((topic: CurriculumTopic) => {
    if (!topics || !subjectId) return;
    const idx = topics.indexOf(topic);
    if (idx < 0 || idx >= topics.length - 1) return;
    const reordered = topics.map((t, i) => ({
      id: t.id,
      sortOrder: i === idx ? topics[idx + 1].sortOrder : i === idx + 1 ? topics[idx].sortOrder : t.sortOrder,
    }));
    reorderMutation.mutate(reordered);
  }, [topics, subjectId, reorderMutation]);

  const handleActivate = useCallback((topic: CurriculumTopic) => {
    if (!subjectId) return;
    activateMutation.mutate(topic.id);
  }, [subjectId, activateMutation]);

  const handleDeactivate = useCallback((topic: CurriculumTopic) => {
    if (!subjectId) return;
    deactivateMutation.mutate(topic.id);
  }, [subjectId, deactivateMutation]);

  const handleCreateProposal = useCallback((data: CreateProposalRequest) => {
    createProposalMutation.mutate(data, {
      onSuccess: () => {
        setProposalDialogOpen(false);
        setTab(TopicsTab.MyProposals);
      },
    });
  }, [createProposalMutation]);

  const showTabs = canOpenTopicsTab || canModerate;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Tabs */}
      {showTabs && (
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab value={TopicsTab.Topics} label={t('topics.tabTitle')} />
          {canPropose && <Tab value={TopicsTab.MyProposals} label={t('topicProposal.myProposals')} />}
        </Tabs>
      )}

      {/* Topics Tab */}
      {tab === TopicsTab.Topics && (
        <>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{t('topics.title')}</Typography>
              <Typography variant="body2" color="text.secondary">{t('topics.description')}</Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              {canPropose && subjectId && (
                <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setProposalDialogOpen(true)}>
                  {t('topicProposal.createButton')}
                </Button>
              )}
              {canCreate && subjectId && (
                <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreate}>
                  {t('topics.createButton')}
                </Button>
              )}
            </Box>
          </Box>

          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel>{t('topics.program')}</InputLabel>
                <Select value={programId ?? ''} label={t('topics.program')} onChange={(e) => { const v = Number(e.target.value); setProgramId(v); setCurriculumId(null); setGradeId(null); setSubjectId(null); }}>
                  <MenuItem value="">—</MenuItem>
                  {(programs ?? []).map((p: { id: number; name: string }) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 150 }} disabled={!programId}>
                <InputLabel>{t('topics.curriculum')}</InputLabel>
                <Select value={curriculumId ?? ''} label={t('topics.curriculum')} onChange={(e) => { const v = Number(e.target.value); setCurriculumId(v); setGradeId(null); setSubjectId(null); }}>
                  <MenuItem value="">—</MenuItem>
                  {(curricula ?? []).map((c: { id: number; name: string }) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 120 }} disabled={!curriculumId}>
                <InputLabel>{t('topics.grade')}</InputLabel>
                <Select value={gradeId ?? ''} label={t('topics.grade')} onChange={(e) => { const v = Number(e.target.value); setGradeId(v); setSubjectId(null); }}>
                  <MenuItem value="">—</MenuItem>
                  {(grades ?? []).map((g: { id: number; gradeLevelName?: string; name?: string }) => <MenuItem key={g.id} value={g.id}>{g.gradeLevelName ?? g.name}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 150 }} disabled={!gradeId}>
                <InputLabel>{t('topics.subject')}</InputLabel>
                <Select value={subjectId ?? ''} label={t('topics.subject')} onChange={(e) => setSubjectId(Number(e.target.value))}>
                  <MenuItem value="">—</MenuItem>
                  {(subjects ?? []).map((s: { id: number; subjectName?: string; name?: string }) => <MenuItem key={s.id} value={s.id}>{s.subjectName ?? s.name}</MenuItem>)}
                </Select>
              </FormControl>
            </Box>
          </Paper>

          {subjectId && (
            <TextField
              size="small"
              placeholder={t('topics.searchPlaceholder')}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              sx={{ maxWidth: 420 }}
              slotProps={{
                input: {
                  startAdornment: <SearchIcon fontSize="small" sx={{ mr: 0.5, color: 'text.disabled' }} />,
                  endAdornment: searchText ? (
                    <ClearIcon
                      fontSize="small"
                      sx={{ cursor: 'pointer', color: 'text.disabled', '&:hover': { color: 'text.primary' } }}
                      onClick={() => setSearchText('')}
                    />
                  ) : null,
                },
              }}
            />
          )}

          {!subjectId ? (
            <Paper variant="outlined" sx={{ p: 6, borderRadius: 2, textAlign: 'center' }}>
              <Typography color="text.secondary">{t('topics.selectSubject')}</Typography>
            </Paper>
          ) : searchText && filteredTopics.length === 0 && !isLoading ? (
            <Paper variant="outlined" sx={{ p: 6, borderRadius: 2, textAlign: 'center' }}>
              <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>{t('topics.notFound')}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('topics.notFoundHint')}</Typography>
              <Button variant="outlined" size="small" onClick={() => setSearchText('')}>{t('topics.clearSearch')}</Button>
            </Paper>
          ) : (
            <TopicsTable
              topics={filteredTopics}
              loading={isLoading}
              onEdit={handleEdit}
              onActivate={handleActivate}
              onDeactivate={handleDeactivate}
              onMoveUp={handleMoveUp}
              onMoveDown={handleMoveDown}
            />
          )}

          {subjectId && (
            <TopicDialog
              mode={(dialogMode ?? 'create') as 'create' | 'edit'}
              parentId={subjectId}
              topic={editingTopic}
              open={dialogMode !== null}
              onClose={() => setDialogMode(null)}
            />
          )}
        </>
      )}

      {/* My Proposals Tab */}
      {tab === TopicsTab.MyProposals && canPropose && (
        <MyProposalsTable />
      )}

      {/* Proposal Create Dialog */}
      {canPropose && (
        <ProposalCreateDialog
          open={proposalDialogOpen}
          onClose={() => setProposalDialogOpen(false)}
          onCreate={handleCreateProposal}
          loading={createProposalMutation.isPending}
          preselectedSubjectId={subjectId}
        />
      )}
    </Box>
  );
};

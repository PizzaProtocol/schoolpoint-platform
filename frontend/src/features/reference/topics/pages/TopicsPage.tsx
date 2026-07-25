import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Tab, Tabs, TextField, Typography } from '@mui/material';
import { Add as AddIcon, Search as SearchIcon, Clear as ClearIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useProgramsList } from '../../../reference/programs/hooks/usePrograms';
import { useGradeSubjectsByProgram } from '../../../reference/curriculum/hooks/useGradeSubjects';
import { useTopicsByGradeSubject, useCreateTopic, useUpdateTopic, useDeleteTopic } from '../hooks/useTopics';
import { TopicsTable } from '../components/TopicsTable';
import { TopicDialog } from '../components/TopicDialog';
import { ProposalCreateDialog } from '../../topics-requests/components/ProposalCreateDialog';
import { MyProposalsTable } from '../../topics-requests/components/MyProposalsTable';
import { usePermissions } from '../../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../../auth/permissions/permission-codes';
import { useCreateProposal } from '../../topics-requests/hooks/useTopicProposals';
import type { TopicResponse } from '../types/topics.types';
import type { CreateProposalRequest } from '../../topics-requests/api/models';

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
  const [gradeSubjectId, setGradeSubjectId] = useState<number | null>(null);
  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const [editingTopic, setEditingTopic] = useState<TopicResponse | null>(null);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [proposalDialogOpen, setProposalDialogOpen] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    timerRef.current = setTimeout(() => setDebouncedSearch(searchText), DEBOUNCE_MS);
    return () => clearTimeout(timerRef.current ?? undefined);
  }, [searchText]);

  const { data: programsData } = useProgramsList({ page: 0, size: 100 });
  const programs = programsData?.content ?? [];
  const { data: gradeSubjectsPage } = useGradeSubjectsByProgram(programId);
  const gradeSubjects = gradeSubjectsPage?.content ?? [];

  const { data: topicsPage, isLoading } = useTopicsByGradeSubject(gradeSubjectId);
  const topics = topicsPage?.content ?? [];
  const createTopic = useCreateTopic();
  const updateTopic = useUpdateTopic();
  const deleteTopic = useDeleteTopic();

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
    return topics.filter((t) => t.title.toLowerCase().includes(q));
  }, [topics, debouncedSearch]);

  const handleCreate = useCallback(() => {
    setEditingTopic(null);
    setDialogMode('create');
  }, []);

  const handleEdit = useCallback((topic: TopicResponse) => {
    setEditingTopic(topic);
    setDialogMode('edit');
  }, []);

  const handleDelete = useCallback((topic: TopicResponse) => {
    if (!gradeSubjectId) return;
    deleteTopic.mutate({ id: topic.id, gradeSubjectId });
  }, [gradeSubjectId, deleteTopic]);

  const handleCreateProposal = useCallback((data: CreateProposalRequest) => {
    createProposalMutation.mutate(data, {
      onSuccess: () => {
        setProposalDialogOpen(false);
        setTab(TopicsTab.MyProposals);
      },
    });
  }, [createProposalMutation]);

  const handleTopicSubmit = useCallback((data: { title: string; code: string; description?: string; sortOrder: number }) => {
    if (!gradeSubjectId) return;
    if (editingTopic) {
      updateTopic.mutate({ id: editingTopic.id, data, gradeSubjectId });
    } else {
      createTopic.mutate({ gradeSubjectId, ...data });
    }
    setDialogMode(null);
    setEditingTopic(null);
  }, [gradeSubjectId, editingTopic, createTopic, updateTopic]);

  const showTabs = canOpenTopicsTab || canModerate;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {showTabs && (
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab value={TopicsTab.Topics} label={t('topics.tabTitle')} />
          {canPropose && <Tab value={TopicsTab.MyProposals} label={t('topicProposal.myProposals')} />}
        </Tabs>
      )}

      {tab === TopicsTab.Topics && (
        <>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{t('topics.title')}</Typography>
              <Typography variant="body2" color="text.secondary">{t('topics.description')}</Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              {canPropose && gradeSubjectId && (
                <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setProposalDialogOpen(true)}>
                  {t('topicProposal.createButton')}
                </Button>
              )}
              {canCreate && gradeSubjectId && (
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
                <Select value={programId ?? ''} label={t('topics.program')} onChange={(e) => { const v = Number(e.target.value); setProgramId(v); setGradeSubjectId(null); }}>
                  <MenuItem value="">—</MenuItem>
                  {programs.map((p) => <MenuItem key={p.id} value={p.id}>{p.title}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 220 }} disabled={!programId}>
                <InputLabel>{t('topics.gradeSubject')}</InputLabel>
                <Select value={gradeSubjectId ?? ''} label={t('topics.gradeSubject')} onChange={(e) => setGradeSubjectId(Number(e.target.value))}>
                  <MenuItem value="">—</MenuItem>
                  {gradeSubjects.map((gs) => (
                    <MenuItem key={gs.id} value={gs.id}>{gs.gradeName} — {gs.subjectName}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
          </Paper>

          {gradeSubjectId && (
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

          {!gradeSubjectId ? (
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
              onDelete={handleDelete}
            />
          )}

          {gradeSubjectId && (
            <TopicDialog
              mode={(dialogMode ?? 'create') as 'create' | 'edit'}
              gradeSubjectId={gradeSubjectId}
              topic={editingTopic}
              open={dialogMode !== null}
              onClose={() => setDialogMode(null)}
              onSubmit={handleTopicSubmit}
            />
          )}
        </>
      )}

      {tab === TopicsTab.MyProposals && canPropose && (
        <MyProposalsTable />
      )}

      {canPropose && (
        <ProposalCreateDialog
          open={proposalDialogOpen}
          onClose={() => setProposalDialogOpen(false)}
          onCreate={handleCreateProposal}
          loading={createProposalMutation.isPending}
          preselectedSubjectId={gradeSubjectId}
        />
      )}
    </Box>
  );
};

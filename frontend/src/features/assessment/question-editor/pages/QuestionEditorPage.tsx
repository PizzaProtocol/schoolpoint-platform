import React, { useState, useEffect } from 'react';
import { Box, Button, Chip, Tab, Tabs, Typography } from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../../../app/router/routes';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { useEditorStore } from '../stores/editorStore';
import { GeneralTab } from '../ui/GeneralTab';
import { AnswersTab } from '../ui/AnswersTab';
import { PreviewTab } from '../ui/PreviewTab';
import { StatusDot } from '../../shared/ui/StatusDot';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { ErrorBanner } from '../../shared/ui/ErrorBanner';
import { EmptyState } from '../../shared/ui/EmptyState';
import { validateQuestion } from '../lib/validation';
import { useQuestion } from '../../question-bank/hooks/useQuestion';
import type { QuestionOption } from '../../shared/model';
import type { EditorTab } from '../stores/editorStore';

const TABS: { key: EditorTab; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'answers', label: 'Answers' },
  { key: 'preview', label: 'Preview' },
];

export const QuestionEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNew = !id;

  const { data: question, isLoading, isError, refetch } = useQuestion(id ?? null);
  const store = useEditorStore();
  const [options, setOptions] = useState<QuestionOption[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [snackbar, setSnackbar] = useState('');

  useEffect(() => {
    if (question?.currentVersion && !isNew) {
      store.loadFromVersion(question.id, question.currentVersion);
      setOptions(question.currentVersion.options);
    } else if (isNew) {
      store.reset();
      setOptions([]);
    }
  }, [question?.id, isNew]);

  const handleSave = () => {
    const state = useEditorStore.getState();
    const errs = validateQuestion({
      title: state.title,
      questionText: state.questionText,
      questionType: state.questionType,
      difficultyLevel: state.difficultyLevel,
      points: state.points,
      activityId: state.activityId,
      options,
    });
    setErrors(errs as Record<string, string>);
    if (Object.keys(errs).length > 0) {
      setSnackbar('Fix errors before saving.');
      return;
    }
    store.setSaveStatus('saving');
    // API call would go here
    setTimeout(() => {
      store.setSaveStatus('saved');
      store.setDirty(false);
      setSnackbar('Saved successfully.');
    }, 500);
  };

  if (isLoading) return <Box sx={{ p: 4 }}><LoadingSkeleton rows={6} height={60} /></Box>;
  if (isError) return <ErrorBanner message="Failed to load question." onRetry={refetch} />;
  if (!question && !isNew) return <EmptyState title="Question not found" action={{ label: 'Back to Bank', onClick: () => navigate(ROUTES.assessmentQuestions) }} />;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Button size="small" startIcon={<ArrowBackIcon />} onClick={() => navigate(-1)} sx={{ textTransform: 'none', color: 'text.secondary' }}>
            Back
          </Button>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>{isNew ? 'New Question' : 'Edit Question'}</Typography>
          {!isNew && question?.currentVersion && (
            <Chip size="small" icon={<StatusDot status={question.currentVersion.status} size={8} />}
              label={`v${question.currentVersion.versionNumber}`} variant="outlined" sx={{ borderRadius: 1, height: 24 }} />
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {store.saveStatus === 'saving' && <Typography variant="caption" color="text.secondary">Saving...</Typography>}
          {store.saveStatus === 'saved' && <Typography variant="caption" color="success.main">Saved ✓</Typography>}
          {store.isDirty && <Typography variant="caption" color="warning.main">Unsaved</Typography>}
          <Button variant="outlined" size="small" onClick={() => navigate(-1)}>Discard</Button>
          <Button variant="contained" size="small" onClick={handleSave} disabled={store.saveStatus === 'saving'}>
            {store.saveStatus === 'saving' ? 'Saving...' : 'Save'}
          </Button>
        </Box>
      </Box>

      {/* Tabs */}
      <Tabs value={store.activeTab} onChange={(_, v) => store.setActiveTab(v)} sx={{ borderBottom: '1px solid', borderColor: 'divider', minHeight: 36 }}>
        {TABS.map((tab) => (
          <Tab key={tab.key} value={tab.key} label={tab.label} sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.85rem', minHeight: 36, py: 0.5 }} />
        ))}
      </Tabs>

      {/* Tab content */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        {store.activeTab === 'general' && <GeneralTab errors={errors} />}
        {store.activeTab === 'answers' && (
          <AnswersTab options={options} onOptionsChange={setOptions} error={errors.options} />
        )}
        {store.activeTab === 'preview' && <PreviewTab options={options} />}
      </Box>

      {snackbar && (
        <Box sx={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', bgcolor: 'background.paper', px: 3, py: 1.5, borderRadius: 2, boxShadow: 3, border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="body2">{snackbar}</Typography>
        </Box>
      )}
    </Box>
  );
};

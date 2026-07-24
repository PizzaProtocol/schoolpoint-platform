import React, { useState } from 'react';
import {
  Box, Button, Chip, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Typography, Dialog, DialogTitle, DialogContent,
} from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../../app/router/routes';
import { ArrowBack as ArrowBackIcon, HelpOutline as HelpOutlineIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useQuestion } from '../hooks/useQuestions';
import { useQuestionVersions, usePublishVersion, useArchiveVersion, useCreateDraft, useUpdateDraft } from '../hooks/useQuestionVersions';
import { useGradeSubjectOptions } from '../hooks/useGradeSubjectOptions';
import { QuestionStatusBadge } from '../components/QuestionStatusBadge';
import { QuestionDifficultyChip } from '../components/QuestionDifficultyChip';
import { QuestionForm } from '../components/QuestionForm';
import { SectionCard, LoadingState, LoadErrorState } from '../../../shared/design-system';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import type { Question, QuestionVersion, QuestionOptionResponse } from '../types/question';
import { QuestionType, QuestionStatus } from '../types/question';

const hasChoiceOptions = (type: QuestionType): boolean =>
  type === QuestionType.SINGLE_CHOICE || type === QuestionType.MULTIPLE_CHOICE || type === QuestionType.TRUE_FALSE;

const OptionRow: React.FC<{ option: QuestionOptionResponse; index: number }> = ({ option, index }) => (
  <TableRow sx={{ bgcolor: option.correct ? 'rgba(76, 175, 80, 0.08)' : undefined, '&:last-child td, &:last-child th': { border: 0 } }}>
    <TableCell sx={{ fontWeight: 600, color: 'text.secondary', width: 60 }}>{index + 1}</TableCell>
    <TableCell>{option.text}</TableCell>
    <TableCell sx={{ width: 100 }}>
      {option.correct
        ? <Chip size="small" label="✓" color="success" sx={{ fontWeight: 700, minWidth: 28 }} />
        : <Typography variant="caption" color="text.disabled">—</Typography>}
    </TableCell>
  </TableRow>
);

export const QuestionDetailsPage: React.FC = () => {
  const { questionId } = useParams<{ questionId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const formatDate = useFormatDate();

  const { data: question, isLoading, isError, refetch } = useQuestion(questionId ?? null);
  const { data: versions = [] } = useQuestionVersions(questionId ?? null);
  const { subjectMap } = useGradeSubjectOptions(null);

  const publishMutation = usePublishVersion();
  const archiveMutation = useArchiveVersion();
  const createDraftMutation = useCreateDraft();
  const updateDraftMutation = useUpdateDraft();

  const [selectedVersion, setSelectedVersion] = useState<QuestionVersion | null>(null);
  const [editing, setEditing] = useState(false);

  const handlePublish = (versionId: string) => {
    if (!questionId) return;
    publishMutation.mutate({ questionId, versionId: versionId as Question['id'] });
  };

  const handleArchive = (versionId: string) => {
    if (!questionId) return;
    archiveMutation.mutate({ questionId, versionId: versionId as Question['id'] });
  };

  const handleCreateDraft = () => {
    if (!questionId) return;
    createDraftMutation.mutate(questionId as Question['id'], {
      onSuccess: () => setSelectedVersion(null),
    });
  };

  if (isLoading) return <LoadingState label={t('common.loading')} />;
  if (isError) return <LoadErrorState onRetry={refetch} />;
  if (!question || !question.currentVersion) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', py: 8 }}>
        <HelpOutlineIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 1 }} />
        <Typography variant="h5" sx={{ fontWeight: 600 }}>{t('questions.notFound')}</Typography>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(ROUTES.assessmentQuestions)} sx={{ textTransform: 'none' }}>
          {t('questions.backToBank')}
        </Button>
      </Box>
    );
  }

  const displayVersion = selectedVersion ?? question.currentVersion;
  const isDraft = displayVersion.status === 'DRAFT';
  const isPublished = displayVersion.status === 'PUBLISHED';

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Breadcrumbs */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
        <Button size="small" startIcon={<ArrowBackIcon />} onClick={() => navigate(ROUTES.assessmentQuestions)}
          sx={{ textTransform: 'none', fontWeight: 500, color: 'text.secondary', '&:hover': { color: 'text.primary' }, mr: 1 }}>
          {t('questions.backToBank')}
        </Button>
        <Typography variant="caption" color="text.disabled" sx={{ cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
          onClick={() => displayVersion.subjectId != null && navigate(`${ROUTES.assessmentQuestions}?subjectId=${displayVersion.subjectId}`)}>
          {displayVersion.subjectId != null ? subjectMap[displayVersion.subjectId] ?? `#${displayVersion.subjectId}` : '#'}
        </Typography>
        <Typography variant="caption" color="text.disabled">→</Typography>
        <Typography variant="caption" color="text.disabled" sx={{ cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
          onClick={() => displayVersion.subjectId != null && displayVersion.topicId != null && navigate(`${ROUTES.assessmentQuestions}?subjectId=${displayVersion.subjectId}&topicId=${displayVersion.topicId}`)}>
          #{displayVersion.topicId ?? '-'}
        </Typography>
        <Typography variant="caption" color="text.disabled">→</Typography>
        <Typography variant="caption" color="text.disabled" sx={{ cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
          onClick={() => displayVersion.subjectId != null && displayVersion.topicId != null && displayVersion.chapterId != null && navigate(`${ROUTES.assessmentQuestions}?subjectId=${displayVersion.subjectId}&topicId=${displayVersion.topicId}&chapterId=${displayVersion.chapterId}`)}>
          #{displayVersion.chapterId ?? '-'}
        </Typography>
        <Typography variant="caption" color="text.disabled">→</Typography>
        <Typography variant="caption" sx={{ fontWeight: 600 }}>{displayVersion.title}</Typography>
      </Box>

      {/* Header */}
      <SectionCard variant="default">
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { sm: 'center' }, gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h4" sx={{ fontWeight: 700, mb: 0.5, wordBreak: 'break-word' }}>{displayVersion.title}</Typography>
            <Typography variant="body2" color="text.secondary">
              {t('questions.createdLabel')} {formatDate(displayVersion.createdAt)} · v{displayVersion.versionNumber}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <QuestionStatusBadge status={displayVersion.status} />
            <QuestionDifficultyChip level={displayVersion.difficultyLevel} />
          </Box>
        </Box>
      </SectionCard>

      {/* Subject → Chapter → Topic */}
      <SectionCard title={`${t('questions.fieldSubject')} → ${t('questions.fieldChapter')} → ${t('questions.fieldTopic')}`}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Typography variant="body1" sx={{ fontWeight: 600 }}>{displayVersion.subjectId != null ? (subjectMap[displayVersion.subjectId] ?? '\u2014') : '\u2014'}</Typography>
          <Typography variant="body2" color="text.disabled">→</Typography>
          <Typography variant="body2">{displayVersion.chapterId ?? '\u2014'}</Typography>
          <Typography variant="body2" color="text.disabled">→</Typography>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>{displayVersion.topicId ?? '\u2014'}</Typography>
        </Box>
      </SectionCard>

      {/* Main info */}
      <SectionCard title={t('questions.generalInfo')}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <InfoField label={t('questions.fieldScope')} value={displayVersion.contentScope} />
          <InfoField label={t('questions.fieldVersion' as const)} value={`v${displayVersion.versionNumber}`} />
          <InfoField label={t('questions.colPoints')} value={String(displayVersion.points)} />
          {displayVersion.xpReward != null && <InfoField label={t('questions.fieldXp')} value={String(displayVersion.xpReward)} />}
        </Box>
      </SectionCard>

      {/* Tags */}
      {displayVersion.tags.length > 0 && (
        <SectionCard title={t('questions.fieldTags')}>
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
            {displayVersion.tags.map((tag) => (
              <Chip key={tag.id} size="small" label={tag.name} variant="outlined" sx={{ borderRadius: 1, height: 24 }} />
            ))}
          </Box>
        </SectionCard>
      )}

      {/* Question text */}
      <SectionCard title={t('questions.fieldQuestionText')}>
        <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.7 }}>
          {displayVersion.questionText}
        </Typography>
      </SectionCard>

      {/* Explanation */}
      {displayVersion.explanation && (
        <SectionCard title={t('questions.fieldExplanation')}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'text.secondary', lineHeight: 1.6 }}>
            {displayVersion.explanation}
          </Typography>
        </SectionCard>
      )}

      {/* Options */}
      {hasChoiceOptions(displayVersion.questionType) ? (
        <SectionCard title={t('questions.fieldOptions')}>
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', width: 60 }}>#</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>{t('questions.optionAnswer')}</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', width: 100 }}>{t('questions.optionCorrect')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {displayVersion.options.map((option, index) => (
                  <OptionRow key={option.id} option={option} index={index} />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>
      ) : (
        <SectionCard>
          <Typography variant="body2" color="text.disabled" sx={{ textAlign: 'center', py: 3 }}>
            {t('questions.noOptionsForType')}
          </Typography>
        </SectionCard>
      )}

      {/* Action buttons for selected version */}
      {displayVersion === question.currentVersion && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {isDraft && (
            <Button variant="contained" color="primary" onClick={() => setEditing(true)}>
              {t('questions.editButton')}
            </Button>
          )}
          {isDraft && (
            <Button variant="contained" color="success" onClick={() => handlePublish(displayVersion.id)} disabled={publishMutation.isPending}>
              {t('questions.publishButton')}
            </Button>
          )}
          {isPublished && (
            <Button variant="outlined" onClick={handleCreateDraft} disabled={createDraftMutation.isPending}>
              {t('questions.createDraftButton')}
            </Button>
          )}
          {isPublished && (
            <Button variant="outlined" color="error" onClick={() => handleArchive(displayVersion.id)} disabled={archiveMutation.isPending}>
              {t('questions.archiveButton')}
            </Button>
          )}
          {isDraft && (
            <Button variant="outlined" color="error" onClick={() => navigate(ROUTES.assessmentQuestions)}>
              {t('questions.deleteButton')}
            </Button>
          )}
        </Box>
      )}

      {/* Version history */}
      {versions.length > 0 && (
        <SectionCard title={t('questions.versionHistory')}>
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>{t('questions.colVersion')}</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>{t('questions.colStatus')}</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>{t('questions.colUpdated')}</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>{t('questions.colActions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[...versions].sort((a, b) => b.versionNumber - a.versionNumber).map((ver) => (
                  <TableRow
                    key={ver.id}
                    hover
                    selected={ver.id === selectedVersion?.id}
                    sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                    onClick={() => setSelectedVersion(ver.id === selectedVersion?.id ? null : ver)}
                  >
                    <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>v{ver.versionNumber}</Typography></TableCell>
                    <TableCell><QuestionStatusBadge status={ver.status} /></TableCell>
                    <TableCell><Typography variant="caption" color="text.secondary">{formatDate(ver.createdAt)}</Typography></TableCell>
                    <TableCell>
                      {ver.status === QuestionStatus.DRAFT && (
                        <Button size="small" variant="text" onClick={(e) => { e.stopPropagation(); setSelectedVersion(ver); setEditing(true); }}>
                          {t('questions.editButton')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>
      )}

      {/* Edit dialog for drafts */}
      <Dialog open={editing} onClose={() => setEditing(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('questions.editTitle')}</DialogTitle>
        <DialogContent>
          <QuestionForm
            initialData={selectedVersion ?? displayVersion}
            isPending={updateDraftMutation.isPending}
            onSubmit={(data) => {
              if (!questionId) return;
              const ver = selectedVersion ?? displayVersion;
              updateDraftMutation.mutate({
                questionId: questionId as Question['id'],
                versionId: ver.id,
                data: {
                  ...data,
                  expectedVersion: (ver as QuestionVersion & { version?: number }).version ?? 0,
                  options: data.options.map((o) => ({ ...o, id: undefined })),
                },
              }, { onSuccess: () => setEditing(false) });
            }}
            onCancel={() => setEditing(false)}
          />
        </DialogContent>
      </Dialog>
    </Box>
  );
};

/* ── Helpers ────────────────────────────────────────── */

const InfoField: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.25 }}>
      {label}
    </Typography>
    <Typography variant="body2">{value}</Typography>
  </Box>
);

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import { Box, Chip, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, CircularProgress, Button, Stack } from '@mui/material';
import { Check as CheckIcon, Close as CloseIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import { LoadErrorState } from '../../../../shared/design-system';
import { useAllProposals, useStartReview, useApproveProposal, useRejectProposal } from '../hooks/useTopicProposals';
import { topicProposalKeys } from '../api/topicProposalKeys';
import { ProposalDetailsDialog } from '../components/ProposalDetailsDialog';
import { RejectDialog } from '../components/RejectDialog';
import { ProposalStatus } from '../api/models';
import type { TopicProposalView } from '../api/models';
import { PROPOSAL_STATUS_COLORS } from '../api/proposalStatusColor';

export const TopicRequestsPage = () => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: page, isLoading, isError } = useAllProposals();
  const startReviewMutation = useStartReview();
  const approveMutation = useApproveProposal();
  const rejectMutation = useRejectProposal();
  const [selectedProposal, setSelectedProposal] = useState<TopicProposalView | null>(null);
  const [proposalToReject, setProposalToReject] = useState<TopicProposalView | null>(null);

  const proposals = page?.content ?? [];

  const handleStartReview = useCallback(
    (id: number) => startReviewMutation.mutate(id),
    [startReviewMutation],
  );

  const handleApprove = useCallback(
    (id: number) => approveMutation.mutate(id),
    [approveMutation],
  );

  const handleReject = useCallback(
    (reason: string) => {
      if (!proposalToReject) return;
      rejectMutation.mutate({ id: proposalToReject.id, data: { rejectionReason: reason } });
      setProposalToReject(null);
    },
    [proposalToReject, rejectMutation],
  );

  const handleOpenProposal = useCallback(
    (proposal: TopicProposalView) => {
      setSelectedProposal(proposal);
    },
    [],
  );

  const handleCloseProposal = useCallback(() => {
    setSelectedProposal(null);
  }, []);

  const handleOpenRejectDialog = useCallback(
    (proposal: TopicProposalView) => {
      setProposalToReject(proposal);
    },
    [],
  );

  const handleCloseRejectDialog = useCallback(() => {
    setProposalToReject(null);
  }, []);

  const handleRetry = useCallback(() => {
    qc.invalidateQueries({ queryKey: topicProposalKeys.allList });
  }, [qc]);

  const handleOpenTopic = useCallback(
    (topicId: number) => {
      navigate(`${CONTENT_ROUTES.topics}?topicId=${topicId}`);
      setSelectedProposal(null);
    },
    [navigate],
  );

  if (isLoading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>;
  }

  if (isError) {
    return <LoadErrorState onRetry={handleRetry} />;
  }

  if (proposals.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 6, borderRadius: 2, textAlign: 'center' }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>{t('topicProposal.noProposalsModerate')}</Typography>
        <Typography variant="body2" color="text.secondary">{t('topicProposal.noProposalsModerateHint')}</Typography>
      </Paper>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>{t('topicProposal.moderationTitle')}</Typography>
        <Typography variant="body2" color="text.secondary">{t('topicProposal.moderationDescription')}</Typography>
      </Box>

      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table aria-label={t('topicProposal.moderationTable')}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>{t('topicProposal.name')}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('topicProposal.statusColumn')}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('topicProposal.createdAt')}</TableCell>
              <TableCell sx={{ fontWeight: 600 }} align="right">{t('topicProposal.actions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {proposals.map((p) => {
              const isNew = p.status === ProposalStatus.NEW;
              const isInReview = p.status === ProposalStatus.IN_REVIEW;
              return (
                <TableRow key={p.id} hover sx={{ cursor: 'pointer' }} onClick={() => handleOpenProposal(p)}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell>
                    <Chip label={t(`topicProposal.status.${p.status}`)} color={PROPOSAL_STATUS_COLORS[p.status]} size="small" />
                  </TableCell>
                  <TableCell>{formatDate(p.createdAt)}</TableCell>
                  <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                      {isNew && (
                        <Button size="small" variant="outlined" onClick={() => handleStartReview(p.id)} disabled={startReviewMutation.isPending}>
                          {t('topicProposal.startReview')}
                        </Button>
                      )}
                      {isInReview && (
                        <>
                          <Button size="small" variant="contained" color="success" startIcon={<CheckIcon />} onClick={() => handleApprove(p.id)} disabled={approveMutation.isPending}>
                            {t('topicProposal.approve')}
                          </Button>
                          <Button size="small" variant="outlined" color="error" startIcon={<CloseIcon />} onClick={() => handleOpenRejectDialog(p)} disabled={rejectMutation.isPending}>
                            {t('topicProposal.reject')}
                          </Button>
                        </>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {page && (
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right' }}>
          {t('topicProposal.pageInfo', {
            from: page.number * page.size + 1,
            to: Math.min((page.number + 1) * page.size, page.totalElements),
            total: page.totalElements,
          })}
        </Typography>
      )}

      <ProposalDetailsDialog open={selectedProposal !== null} proposal={selectedProposal} onClose={handleCloseProposal} onOpenTopic={handleOpenTopic} />
      <RejectDialog open={proposalToReject !== null} onClose={handleCloseRejectDialog} onReject={handleReject} loading={rejectMutation.isPending} />
    </Box>
  );
};

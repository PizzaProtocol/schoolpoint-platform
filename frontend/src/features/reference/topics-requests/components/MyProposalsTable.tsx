import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, Chip, Box, CircularProgress } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import { LoadErrorState } from '../../../../shared/design-system';
import { useMyProposals } from '../hooks/useTopicProposals';
import { topicProposalKeys } from '../api/topicProposalKeys';
import { ProposalDetailsDialog } from './ProposalDetailsDialog';
import { useState } from 'react';
import { PROPOSAL_STATUS_COLORS } from '../api/proposalStatusColor';
import type { TopicProposalView } from '../api/models';

export const MyProposalsTable = () => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { data: proposals, isLoading, isError } = useMyProposals();
  const qc = useQueryClient();
  const [selectedProposal, setSelectedProposal] = useState<TopicProposalView | null>(null);

  const handleOpenProposal = useCallback(
    (proposal: TopicProposalView) => {
      setSelectedProposal(proposal);
    },
    [],
  );

  const handleCloseProposal = useCallback(() => {
    setSelectedProposal(null);
  }, []);

  if (isLoading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>;
  }

  if (isError) {
    return <LoadErrorState onRetry={() => qc.invalidateQueries({ queryKey: topicProposalKeys.my })} />;
  }

  if (!proposals || proposals.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 6, borderRadius: 2, textAlign: 'center' }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>{t('topicProposal.noProposals')}</Typography>
        <Typography variant="body2" color="text.secondary">{t('topicProposal.noProposalsHint')}</Typography>
      </Paper>
    );
  }

  return (
    <>
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table aria-label={t('topicProposal.myProposals')}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>{t('topicProposal.name')}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('topicProposal.statusColumn')}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('topicProposal.createdAt')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {proposals.map((p) => (
              <TableRow
                key={p.id}
                hover
                sx={{ cursor: 'pointer' }}
                onClick={() => handleOpenProposal(p)}
              >
                <TableCell>{p.name}</TableCell>
                <TableCell>
                  <Chip
                    label={t(`topicProposal.status.${p.status}`)}
                    color={PROPOSAL_STATUS_COLORS[p.status]}
                    size="small"
                  />
                </TableCell>
                <TableCell>{formatDate(p.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <ProposalDetailsDialog
        open={selectedProposal !== null}
        proposal={selectedProposal}
        onClose={handleCloseProposal}
      />
    </>
  );
};

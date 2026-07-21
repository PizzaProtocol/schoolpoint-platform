import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Typography,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import { usePermissions } from '../../../../auth/permissions/usePermissions';

import { type TopicProposalView, ProposalStatus } from '../api/models';
import { PROPOSAL_STATUS_COLORS } from '../api/proposalStatusColor';

interface Props {
  open: boolean;
  proposal: TopicProposalView | null;
  onClose: () => void;
  onOpenTopic?: (topicId: number) => void;
}

export const ProposalDetailsDialog = ({ open, proposal, onClose, onOpenTopic }: Props) => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { hasPermission } = usePermissions();

  const canViewTopic = hasPermission('PROGRAM_CURRICULUM_VIEW');

  if (!proposal) return null;

  const isNewOrInReview =
    proposal.status === ProposalStatus.NEW ||
    proposal.status === ProposalStatus.IN_REVIEW;

  const isApproved = proposal.status === ProposalStatus.APPROVED;
  const isRejected = proposal.status === ProposalStatus.REJECTED;
  const topicId = proposal.topicId;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="proposal-details-title">
      <DialogTitle id="proposal-details-title" sx={{ fontWeight: 600, pb: 1 }}>
        {proposal.name}
        <Chip
          label={t(`topicProposal.status.${proposal.status}`)}
          color={PROPOSAL_STATUS_COLORS[proposal.status]}
          size="small"
          sx={{ ml: 2 }}
        />
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {/* ── Основная информация ── */}
          {proposal.code != null && (
            <Row label={t('topicProposal.code')} value={proposal.code} />
          )}
          {proposal.description != null && (
            <Row label={t('topicProposal.description')} value={proposal.description} />
          )}
          {proposal.comment != null && (
            <Row label={t('topicProposal.comment')} value={proposal.comment} />
          )}
          {proposal.author && (
            <Row label={t('topicProposal.author')} value={proposal.author.fullName} />
          )}
          <Row label={t('topicProposal.createdAt')} value={formatDate(proposal.createdAt)} />

          {/* ── История рассмотрения ── */}
          {!isNewOrInReview && (
            <>
              <Divider />

              <Typography variant="caption" color="text.secondary">
                {t('topicProposal.reviewInfo')}
              </Typography>

              {proposal.reviewer && (
                <Row label={t('topicProposal.moderator')} value={proposal.reviewer.fullName} />
              )}

              {proposal.reviewedAt != null && (
                <Row label={t('topicProposal.reviewedAt')} value={formatDate(proposal.reviewedAt)} />
              )}

              {isRejected && proposal.rejectionReason != null && (
                <Row label={t('topicProposal.rejectionReason')} value={proposal.rejectionReason} />
              )}

              {isApproved && topicId != null && (
                <Row
                  label={t('topicProposal.topic')}
                  value={
                    canViewTopic && onOpenTopic
                      ? t('topicProposal.linkToTopic')
                      : String(topicId)
                  }
                  onClick={
                    canViewTopic && onOpenTopic
                      ? () => onOpenTopic(topicId)
                      : undefined
                  }
                />
              )}
            </>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>
          {t('common.close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

type RowProps = {
  label: string;
  value: string;
} & (
  | { onClick?: undefined }
  | { onClick: () => void }
);

const Row = ({ label, value, onClick }: RowProps) => (
  <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
    <Typography
      variant="body2"
      sx={{ fontWeight: 500, minWidth: 140, color: 'text.secondary', flexShrink: 0 }}
    >
      {label}:
    </Typography>
    {onClick ? (
      <Button variant="text" size="small" sx={{ p: 0, minWidth: 0, textTransform: 'none' }} onClick={onClick}>
        {value}
      </Button>
    ) : (
      <Typography
        variant="body2"
        sx={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}
      >
        {value}
      </Typography>
    )}
  </Box>
);

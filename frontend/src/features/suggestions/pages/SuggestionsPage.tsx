import React, { useState } from 'react';
import {
  Box,
  Typography,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  CheckCircle as ApproveIcon,
  Cancel as RejectIcon,
  CancelOutlined as CancelIcon,
} from '@mui/icons-material';
import { usePermissions } from '../../../shared/rbac/hooks/usePermissions';
import { PermissionCode } from '../../../shared/rbac/constants/permission-codes';
import {
  useMyTopicProposals,
  useAllTopicProposals,
  useApproveTopicProposal,
  useRejectTopicProposal,
  useCancelTopicProposal,
} from '../hooks/useTopicProposals';
import { RejectProposalDialog } from '../components/RejectProposalDialog';
import type { TopicProposal, TopicProposalStatus } from '../types/TopicProposal';

const STATUS_LABELS: Record<TopicProposalStatus, { label: string; color: 'warning' | 'success' | 'error' | 'default' }> = {
  PENDING: { label: 'На проверке', color: 'warning' },
  APPROVED: { label: 'Одобрено', color: 'success' },
  REJECTED: { label: 'Отклонено', color: 'error' },
  CANCELLED: { label: 'Отменено', color: 'default' },
};

const SuggestionsPage: React.FC = () => {
  const { hasPermission } = usePermissions();
  const canViewAll = hasPermission(PermissionCode.TOPIC_PROPOSAL_VIEW_ALL);
  const canReview = hasPermission(PermissionCode.TOPIC_PROPOSAL_APPROVE) || hasPermission(PermissionCode.TOPIC_PROPOSAL_REJECT);

  const [statusFilter, setStatusFilter] = useState<TopicProposalStatus | undefined>(undefined);
  const [rejectTarget, setRejectTarget] = useState<TopicProposal | null>(null);

  const myProposals = useMyTopicProposals({ status: statusFilter, page: 0, size: 50 });
  const allProposals = useAllTopicProposals({ status: statusFilter, page: 0, size: 50 });

  const approveProposal = useApproveTopicProposal();
  const rejectProposal = useRejectTopicProposal();
  const cancelProposal = useCancelTopicProposal();

  const proposals = canViewAll ? allProposals : myProposals;
  const items = proposals.data?.content ?? [];

  const handleApprove = async (id: number) => {
    await approveProposal.mutateAsync({ id });
  };

  const handleCancel = async (id: number) => {
    await cancelProposal.mutateAsync(id);
  };

  if (proposals.isLoading) {
    return (
      <Box sx={{ p: 3, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        Предложения тем
      </Typography>

      <Tabs
        value={statusFilter ?? 'all'}
        onChange={(_, v) => setStatusFilter(v === 'all' ? undefined : v)}
        sx={{ mb: 2 }}
      >
        <Tab label="Все" value="all" />
        <Tab label="На проверке" value="PENDING" />
        <Tab label="Одобрено" value="APPROVED" />
        <Tab label="Отклонено" value="REJECTED" />
        <Tab label="Отменено" value="CANCELLED" />
      </Tabs>

      {items.length === 0 ? (
        <Alert severity="info">Нет предложений тем</Alert>
      ) : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Статус</TableCell>
                <TableCell>Тема</TableCell>
                <TableCell>Предмет</TableCell>
                <TableCell>Автор</TableCell>
                <TableCell>Создано</TableCell>
                <TableCell align="right">Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((proposal) => {
                const statusInfo = STATUS_LABELS[proposal.status];
                return (
                  <TableRow key={proposal.id}>
                    <TableCell>
                      <Chip label={statusInfo.label} color={statusInfo.color} size="small" />
                    </TableCell>
                    <TableCell>{proposal.title}</TableCell>
                    <TableCell>
                      {proposal.subjectName} · {proposal.gradeLevel} класс
                    </TableCell>
                    <TableCell>{proposal.createdByName ?? `User #${proposal.createdBy}`}</TableCell>
                    <TableCell>
                      {new Date(proposal.createdAt).toLocaleDateString('ru-RU')}
                    </TableCell>
                    <TableCell align="right">
                      {proposal.status === 'PENDING' && canReview && (
                        <>
                          <Tooltip title="Одобрить">
                            <IconButton
                              color="success"
                              onClick={() => void handleApprove(proposal.id)}
                              disabled={approveProposal.isPending}
                            >
                              <ApproveIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Отклонить">
                            <IconButton
                              color="error"
                              onClick={() => setRejectTarget(proposal)}
                              disabled={rejectProposal.isPending}
                            >
                              <RejectIcon />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                      {proposal.status === 'PENDING' && !canViewAll && (
                        <Tooltip title="Отменить">
                          <IconButton
                            onClick={() => void handleCancel(proposal.id)}
                            disabled={cancelProposal.isPending}
                          >
                            <CancelIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {rejectTarget && (
        <RejectProposalDialog
          open={true}
          onClose={() => setRejectTarget(null)}
          proposalId={rejectTarget.id}
          proposalTitle={rejectTarget.title}
        />
      )}
    </Box>
  );
};

export default SuggestionsPage;

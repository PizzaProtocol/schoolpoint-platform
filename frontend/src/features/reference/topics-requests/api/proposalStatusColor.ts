import { ProposalStatus } from './models';

export const PROPOSAL_STATUS_COLORS: Record<ProposalStatus, 'info' | 'warning' | 'success' | 'error'> = {
  [ProposalStatus.NEW]: 'info',
  [ProposalStatus.IN_REVIEW]: 'warning',
  [ProposalStatus.APPROVED]: 'success',
  [ProposalStatus.REJECTED]: 'error',
};

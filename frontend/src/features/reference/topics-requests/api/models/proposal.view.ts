/*
 * ── ViewModel: UI layer ──────────────────────────────────────────
 *
 * Enriched with author / reviewer metadata that the backend DTO does
 * NOT yet include. Components must only consume the ViewModel.
 *
 * The mapper (topicProposalMapper.ts) transforms DTOs into ViewModels
 * at the hook boundary. When the backend starts returning author /
 * reviewer data, only the mapper needs to be updated.
 */

import type { TopicProposal } from './proposal.dto';

export interface ProposalAuthor {
  id: number;
  fullName: string;
}

export interface ProposalReviewer {
  id: number;
  fullName: string;
}

export interface TopicProposalView extends TopicProposal {
  author?: ProposalAuthor;
  reviewer?: ProposalReviewer;
}

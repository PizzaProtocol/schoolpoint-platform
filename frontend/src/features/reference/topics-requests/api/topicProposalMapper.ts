/*
 * ── Mapper: DTO ↔ ViewModel ──────────────────────────────────────
 *
 * Transforms transport-layer DTOs into UI-layer ViewModels.
 * This is the ONLY place that bridges the two layers.
 *
 * When the backend starts returning author / reviewer data (createdBy,
 * reviewedBy), update toTopicProposalView() here — no component needs
 * to change.
 */

import type { TopicProposal, PageResponse } from './models';
import type { TopicProposalView } from './models';

/**
 * Maps a single DTO to a ViewModel.
 * Returns the DTO as-is until backend ships author/reviewer fields.
 */
export function toTopicProposalView(dto: TopicProposal): TopicProposalView {
  return dto;
}

/**
 * Maps an array of DTOs to ViewModels.
 */
export function toTopicProposalViewList(dtos: TopicProposal[]): TopicProposalView[] {
  return dtos.map(toTopicProposalView);
}

/**
 * Maps a paginated backend response (Page<TopicProposal>) to Page<TopicProposalView>.
 */
export function toTopicProposalViewPage(
  page: PageResponse<TopicProposal>,
): PageResponse<TopicProposalView> {
  return {
    ...page,
    content: page.content.map(toTopicProposalView),
  };
}

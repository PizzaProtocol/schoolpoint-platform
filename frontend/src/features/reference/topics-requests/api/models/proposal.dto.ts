/*
 * ── DTO: transport layer ─────────────────────────────────────────
 *
 * Exact mirror of the backend CurriculumTopicProposalResponse DTO.
 * All nullable Java fields (String, Long, Instant) are serialised as
 * `null` in JSON — Jackson default-property-inclusion is NOT configured
 * to omit nulls. Therefore `| null` is used, NOT `| undefined`.
 *
 * These types should ONLY be used by the API layer and mappers.
 * UI components must consume ViewModels only.
 */

export const ProposalStatus = {
  NEW: 'NEW',
  IN_REVIEW: 'IN_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;

export type ProposalStatus = (typeof ProposalStatus)[keyof typeof ProposalStatus];

export interface TopicProposal {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  comment: string | null;
  curriculumGradeSubjectId: number;
  status: ProposalStatus;
  rejectionReason: string | null;
  topicId: number | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProposalRequest {
  name: string;
  code?: string;
  description?: string;
  comment?: string;
  curriculumGradeSubjectId: number;
}

export interface RejectProposalRequest {
  rejectionReason: string;
}

/*
 * ── Filter DTO ────────────────────────────────────────────────────
 *
 * Maps to backend CurriculumTopicProposalFilter.
 * Sent as query parameters via @ModelAttribute.
 */

export interface TopicProposalFilter {
  status?: ProposalStatus;
  createdBy?: number;
  createdAfter?: string;
  createdBefore?: string;
  page?: number;
  size?: number;
  sort?: string;
}

/*
 * ── Generic page response ─────────────────────────────────────────
 *
 * Mirror of Spring Data Page<T>.
 */

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

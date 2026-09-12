export interface TopicProposal {
  id: number;
  programId: number;
  programTitle: string;
  programGradeSubjectId: number;
  subjectName: string;
  gradeLevel: number;
  title: string;
  description?: string;
  reason: string;
  status: TopicProposalStatus;
  createdBy: number;
  createdByName?: string;
  reviewedBy?: number;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewComment?: string;
  cancelledAt?: string;
  createdTopicId?: number;
  createdAt: string;
  updatedAt: string;
}

export type TopicProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface CreateTopicProposalRequest {
  programGradeSubjectId: number;
  title: string;
  description?: string;
  reason: string;
  orderIndex?: number;
}

export interface RejectProposalRequest {
  reviewComment: string;
}

export interface TopicProposalListParams {
  status?: TopicProposalStatus;
  page?: number;
  size?: number;
}

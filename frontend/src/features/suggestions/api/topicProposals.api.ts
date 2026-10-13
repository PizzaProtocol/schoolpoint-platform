import { apiClient } from '@/shared/api/client/ApiClient';
import type {
  TopicProposal,
  CreateTopicProposalRequest,
  RejectProposalRequest,
  TopicProposalListParams,
} from '../types/TopicProposal';

const BASE = '/api/v1/topic-proposals';

export const topicProposalsApi = {
  create: async (data: CreateTopicProposalRequest): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(BASE, data);
    return response;
  },

  listMy: async (params?: TopicProposalListParams): Promise<{ content: TopicProposal[]; totalElements: number }> => {
    const response = await apiClient.get<{ content: TopicProposal[]; totalElements: number }>(
      `${BASE}/my`,
      { params }
    );
    return response;
  },

  listAll: async (params?: TopicProposalListParams): Promise<{ content: TopicProposal[]; totalElements: number }> => {
    const response = await apiClient.get<{ content: TopicProposal[]; totalElements: number }>(
      BASE,
      { params }
    );
    return response;
  },

  getById: async (id: number): Promise<TopicProposal> => {
    const response = await apiClient.get<TopicProposal>(`${BASE}/${id}`);
    return response;
  },

  approve: async (id: number, reviewComment?: string): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(
      `${BASE}/${id}/approve`,
      null,
      { params: { reviewComment } }
    );
    return response;
  },

  reject: async (id: number, data: RejectProposalRequest): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(`${BASE}/${id}/reject`, data);
    return response;
  },

  cancel: async (id: number): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(`${BASE}/${id}/cancel`);
    return response;
  },
};

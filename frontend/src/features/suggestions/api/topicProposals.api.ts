import { apiClient } from '@/shared/api/client/ApiClient';
import { API_ENDPOINTS } from '@/shared/api/endpoints';
import type {
  TopicProposal,
  CreateTopicProposalRequest,
  RejectProposalRequest,
  TopicProposalListParams,
} from '../types/TopicProposal';

const BASE = API_ENDPOINTS.topicProposals.base;

export const topicProposalsApi = {
  create: async (data: CreateTopicProposalRequest): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(BASE, data);
    return response;
  },

  listMy: async (params?: TopicProposalListParams): Promise<{ content: TopicProposal[]; totalElements: number }> => {
    const response = await apiClient.get<{ content: TopicProposal[]; totalElements: number }>(
      API_ENDPOINTS.topicProposals.my,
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
    const response = await apiClient.get<TopicProposal>(API_ENDPOINTS.topicProposals.byId(id));
    return response;
  },

  approve: async (id: number, reviewComment?: string): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(
      API_ENDPOINTS.topicProposals.approve(id),
      null,
      { params: { reviewComment } }
    );
    return response;
  },

  reject: async (id: number, data: RejectProposalRequest): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(API_ENDPOINTS.topicProposals.reject(id), data);
    return response;
  },

  cancel: async (id: number): Promise<TopicProposal> => {
    const response = await apiClient.post<TopicProposal>(API_ENDPOINTS.topicProposals.cancel(id));
    return response;
  },
};

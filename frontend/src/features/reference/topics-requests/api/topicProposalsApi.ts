import { axiosClient } from '../../../../shared/api/axios-client';
import { buildTopicProposalQuery } from './topicProposalQuery';
import type {
  TopicProposal,
  CreateProposalRequest,
  RejectProposalRequest,
  TopicProposalFilter,
  PageResponse,
} from './models';

const BASE = '/api/v1/curriculum-topic-proposals';

export const topicProposalsApi = {
  create: (body: CreateProposalRequest) =>
    axiosClient.post<TopicProposal>(BASE, body).then((r) => r.data),

  listMy: () =>
    axiosClient.get<TopicProposal[]>(`${BASE}/my`).then((r) => r.data),

  listAll: (filter?: TopicProposalFilter) =>
    axiosClient
      .get<PageResponse<TopicProposal>>(BASE, { params: buildTopicProposalQuery(filter) })
      .then((r) => r.data),

  getById: (id: number) =>
    axiosClient.get<TopicProposal>(`${BASE}/${id}`).then((r) => r.data),

  startReview: (id: number) =>
    axiosClient.post<TopicProposal>(`${BASE}/${id}/start-review`).then((r) => r.data),

  approve: (id: number) =>
    axiosClient.post<TopicProposal>(`${BASE}/${id}/approve`).then((r) => r.data),

  reject: (id: number, body: RejectProposalRequest) =>
    axiosClient.post<TopicProposal>(`${BASE}/${id}/reject`, body).then((r) => r.data),
};

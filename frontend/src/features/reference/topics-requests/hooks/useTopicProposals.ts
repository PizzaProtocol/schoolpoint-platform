import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { topicProposalsApi } from '../api/topicProposalsApi';
import { topicProposalKeys } from '../api/topicProposalKeys';
import type {
  CreateProposalRequest,
  RejectProposalRequest,
  TopicProposalFilter,
} from '../api/models';
import {
  toTopicProposalViewList,
  toTopicProposalView,
  toTopicProposalViewPage,
} from '../api/models';

export const useMyProposals = () =>
  useQuery({
    queryKey: topicProposalKeys.my,
    queryFn: async () => toTopicProposalViewList(await topicProposalsApi.listMy()),
  });

export const useAllProposals = (filter?: TopicProposalFilter) =>
  useQuery({
    queryKey: topicProposalKeys.all(filter),
    queryFn: async () => toTopicProposalViewPage(await topicProposalsApi.listAll(filter)),
  });

export const useProposalById = (id: number | null) =>
  useQuery({
    queryKey: topicProposalKeys.detail(id!),
    queryFn: async () => {
      if (id == null) throw new Error('Proposal id is required');
      return toTopicProposalView(await topicProposalsApi.getById(id));
    },
    enabled: id != null,
  });

export const useCreateProposal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateProposalRequest) =>
      toTopicProposalView(await topicProposalsApi.create(body)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: topicProposalKeys.my });
    },
  });
};

export const useStartReview = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      toTopicProposalView(await topicProposalsApi.startReview(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: topicProposalKeys.allList });
    },
  });
};

export const useApproveProposal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      toTopicProposalView(await topicProposalsApi.approve(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: topicProposalKeys.my });
      qc.invalidateQueries({ queryKey: topicProposalKeys.allList });
    },
  });
};

export const useRejectProposal = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: number; data: RejectProposalRequest }) =>
      toTopicProposalView(await topicProposalsApi.reject(id, data)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: topicProposalKeys.my });
      qc.invalidateQueries({ queryKey: topicProposalKeys.allList });
    },
  });
};

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { topicProposalsApi } from '../api/topicProposals.api';
import type {
  CreateTopicProposalRequest,
  RejectProposalRequest,
  TopicProposalListParams,
} from '../types/TopicProposal';

export const topicProposalKeys = {
  all: ['topicProposals'] as const,
  my: (params?: TopicProposalListParams) => [...topicProposalKeys.all, 'my', params] as const,
  allList: (params?: TopicProposalListParams) => [...topicProposalKeys.all, 'allList', params] as const,
  detail: (id: number) => [...topicProposalKeys.all, 'detail', id] as const,
};

export function useMyTopicProposals(params?: TopicProposalListParams) {
  return useQuery({
    queryKey: topicProposalKeys.my(params),
    queryFn: () => topicProposalsApi.listMy(params),
  });
}

export function useAllTopicProposals(params?: TopicProposalListParams) {
  return useQuery({
    queryKey: topicProposalKeys.allList(params),
    queryFn: () => topicProposalsApi.listAll(params),
  });
}

export function useTopicProposalDetail(id: number) {
  return useQuery({
    queryKey: topicProposalKeys.detail(id),
    queryFn: () => topicProposalsApi.getById(id),
    enabled: !!id,
  });
}

export function useCreateTopicProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTopicProposalRequest) => topicProposalsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicProposalKeys.all });
    },
  });
}

export function useApproveTopicProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reviewComment }: { id: number; reviewComment?: string }) =>
      topicProposalsApi.approve(id, reviewComment),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicProposalKeys.all });
    },
  });
}

export function useRejectTopicProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: RejectProposalRequest }) =>
      topicProposalsApi.reject(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicProposalKeys.all });
    },
  });
}

export function useCancelTopicProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicProposalsApi.cancel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicProposalKeys.all });
    },
  });
}

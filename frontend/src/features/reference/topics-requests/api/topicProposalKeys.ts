import type { TopicProposalFilter } from './models';

export const topicProposalKeys = {
  root: ['topicProposals'] as const,
  my: ['topicProposals', 'my'] as const,
  all: (filter?: TopicProposalFilter) => ['topicProposals', 'all', filter] as const,
  allList: ['topicProposals', 'all'] as const,
  detail: (id: number) => ['topicProposals', 'detail', id] as const,
};

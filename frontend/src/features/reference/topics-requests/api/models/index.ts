export {
  ProposalStatus,
  type TopicProposal,
  type CreateProposalRequest,
  type RejectProposalRequest,
  type TopicProposalFilter,
  type PageResponse,
} from './proposal.dto';

export {
  type TopicProposalView,
  type ProposalAuthor,
  type ProposalReviewer,
} from './proposal.view';

export {
  toTopicProposalView,
  toTopicProposalViewList,
  toTopicProposalViewPage,
} from '../topicProposalMapper';

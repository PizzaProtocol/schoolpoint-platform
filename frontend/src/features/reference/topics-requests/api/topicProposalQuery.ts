/*
 * ── Query-parameter builder ──────────────────────────────────────
 *
 * Converts a typed TopicProposalFilter into URL query parameters.
 * Returns Partial<TopicProposalFilter> so TypeScript controls every
 * parameter name — no loose Record<string, …>.
 *
 * When a new field is added to TopicProposalFilter, add one line here.
 * The API client itself stays untouched.
 */

import type { TopicProposalFilter } from './models';

export function buildTopicProposalQuery(
  filter?: TopicProposalFilter,
): Partial<TopicProposalFilter> {
  if (!filter) return {};

  const params: Partial<TopicProposalFilter> = {};

  if (filter.status) params.status = filter.status;
  if (filter.createdBy != null) params.createdBy = filter.createdBy;
  if (filter.createdAfter) params.createdAfter = filter.createdAfter;
  if (filter.createdBefore) params.createdBefore = filter.createdBefore;
  if (filter.page != null) params.page = filter.page;
  if (filter.size != null) params.size = filter.size;
  if (filter.sort) params.sort = filter.sort;

  return params;
}

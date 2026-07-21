import { getNavigationIndex, type IndexedNode } from './NavigationIndexService';

export const QuickActionService = {
  findTop(query: string, limit = 5): IndexedNode[] {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return [];

    const results = index.search(query);

    const scored = results.map((node) => ({
      node,
      score: scoreNode(node, query),
    }));

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.node);
  },
};

function scoreNode(node: IndexedNode, query: string): number {
  const lower = query.toLowerCase();
  let score = 0;

  if (node.titleKey?.toLowerCase() === lower) score += 100;
  else if (node.titleKey?.toLowerCase().startsWith(lower)) score += 50;
  else if (node.titleKey?.toLowerCase().includes(lower)) score += 20;

  if (node.featureCode?.toLowerCase() === lower) score += 80;
  else if (node.featureCode?.toLowerCase().startsWith(lower)) score += 40;

  if (node.description?.toLowerCase().includes(lower)) score += 10;
  if (node.featureTitle?.toLowerCase().includes(lower)) score += 10;

  if (node.status === 'disabled') score -= 50;

  return score;
}

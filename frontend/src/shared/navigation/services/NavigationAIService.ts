import { getNavigationIndex, type IndexedNode } from './NavigationIndexService';

export const NavigationAIService = {
  findFeature(name: string): IndexedNode | undefined {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return undefined;

    const lower = name.toLowerCase();

    const exact = index
      .getAllNodes()
      .find(
        (n) =>
          n.titleKey?.toLowerCase() === lower ||
          n.featureCode?.toLowerCase() === lower ||
          n.featureTitle?.toLowerCase() === lower,
      );
    if (exact) return exact;

    return index
      .getAllNodes()
      .find(
        (n) =>
          n.titleKey?.toLowerCase().includes(lower) ||
          n.featureTitle?.toLowerCase().includes(lower) ||
          n.description?.toLowerCase().includes(lower),
      );
  },

  findRoute(featureCode: string): IndexedNode | undefined {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return undefined;
    return index.getByFeature(featureCode);
  },

  suggest(query: string): IndexedNode[] {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return [];
    return index.search(query).slice(0, 10);
  },
};

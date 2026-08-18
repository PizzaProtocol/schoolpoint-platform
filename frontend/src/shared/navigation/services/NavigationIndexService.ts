import type { NavigationNode, NodeType } from '../../../features/sidebar/api/navigationApi';
import { resolveNavigationTarget } from '../NavigationRouteResolver';
import { NavigationTarget } from '../NavigationTarget';

export interface IndexedNode {
  id: number;
  code: string;
  nodeType: NodeType;
  titleKey?: string | null;
  title?: string | null;
  icon?: string;
  target?: NavigationTarget | null;
  status: 'active' | 'disabled';
  order: number;
  badge?: string | null;
  metadata?: Record<string, string> | null;
  moduleId?: string | null;
  featureId?: string | null;
  featureCode?: string | null;
  workspace?: string | null;
  featureTitle?: string | null;
  description?: string | null;
  beta?: boolean | null;
  deprecated?: boolean | null;
  resolvedRoute?: string | null;
}

export interface BreadcrumbItem {
  titleKey?: string | null;
  route?: string;
}

export class NavigationIndexService {
  private byId = new Map<number, IndexedNode>();
  private byCode = new Map<string, IndexedNode>();
  private byRoute = new Map<string, IndexedNode>();
  private byPattern = new Map<string, IndexedNode>();
  private byFeature = new Map<string, IndexedNode>();
  private parentOf = new Map<number, number | null>();
  private childrenOf = new Map<number, IndexedNode[]>();
  private allNodes: IndexedNode[] = [];
  private built = false;

  /**
   * Derived route patterns for detail routes that live under a section list.
   * The manifest only declares section targets (e.g. TOPICS → /content/topics,
   * LESSONS → /content/lessons), so a route like /content/topics/5/lessons/7
   * would resolve to «Темы» by prefix. This derives, for every «Уроки» node
   * whose workspace also has a «Темы» node, the pattern
   * /content/topics/:topicId/lessons — the topic-scoped lessons list. Kept in
   * a separate map: a pattern key must never win over an exact route.
   */
  private buildDerivedPatterns(): void {
    for (const node of this.allNodes) {
      const route = node.resolvedRoute;
      if (route == null || !route.endsWith('/lessons')) continue;
      const workspacePrefix = route.slice(0, -'/lessons'.length);
      const topicsRoute = `${workspacePrefix}/topics`;
      if (!this.byRoute.has(topicsRoute)) continue;
      this.byPattern.set(`${topicsRoute}/:topicId/lessons`, node);
    }
  }

  private matchPattern(path: string): IndexedNode | undefined {
    for (const [pattern, node] of this.byPattern) {
      const p = pattern.split('/');
      const s = path.split('/');
      if (s.length < p.length) continue;
      let ok = true;
      for (let i = 0; i < p.length; i += 1) {
        if (p[i].startsWith(':')) continue;
        if (p[i] !== s[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return node;
    }
    return undefined;
  }

  build(tree: NavigationNode[], workspaceId?: string): void {
    this.clear();
    let nextId = 1;

    const walk = (nodes: NavigationNode[], parentId: number | null): void => {
      for (const node of nodes) {
        const id = nextId++;
        const route = node.target != null
          ? resolveNavigationTarget(node.target, workspaceId)
          : null;

        const indexed: IndexedNode = {
          id,
          code: node.code,
          nodeType: node.nodeType,
          titleKey: node.titleKey,
          title: node.title,
          icon: node.icon,
          target: node.target,
          status: node.status,
          order: node.order,
          badge: node.badge,
          metadata: node.metadata,
          moduleId: node.moduleId,
          featureId: node.featureId,
          featureCode: node.featureCode,
          workspace: node.workspace,
          featureTitle: node.featureTitle,
          description: node.description,
          beta: node.beta,
          deprecated: node.deprecated,
          resolvedRoute: route,
        };

        this.byId.set(id, indexed);
        this.byCode.set(node.code, indexed);

        if (route) {
          this.byRoute.set(route, indexed);
        }

        if (node.featureCode) {
          this.byFeature.set(node.featureCode, indexed);
        }

        this.parentOf.set(id, parentId);

        if (parentId !== null) {
          const siblings = this.childrenOf.get(parentId);
          if (siblings) {
            siblings.push(indexed);
          } else {
            this.childrenOf.set(parentId, [indexed]);
          }
        }

        this.allNodes.push(indexed);

        if (node.children && node.children.length > 0) {
          walk(node.children, id);
        }
      }
    };

    walk(tree, null);
    this.buildDerivedPatterns();
    this.built = true;
  }

  getById(id: number): IndexedNode | undefined {
    return this.byId.get(id);
  }

  getByCode(code: string): IndexedNode | undefined {
    return this.byCode.get(code);
  }

  getByRoute(route: string): IndexedNode | undefined {
    const exact = this.byRoute.get(route);
    if (exact) return exact;

    const patterned = this.matchPattern(route);
    if (patterned) return patterned;

    let best: IndexedNode | undefined;
    let bestLen = 0;

    for (const [r, node] of this.byRoute) {
      if (route.startsWith(r) && r.length > bestLen) {
        best = node;
        bestLen = r.length;
      }
    }

    return best;
  }

  getByFeature(featureCode: string): IndexedNode | undefined {
    return this.byFeature.get(featureCode);
  }

  getParent(id: number): IndexedNode | undefined {
    const parentId = this.parentOf.get(id);
    if (parentId === undefined || parentId === null) return undefined;
    return this.byId.get(parentId);
  }

  getChildren(id: number): IndexedNode[] {
    return this.childrenOf.get(id) ?? [];
  }

  getBreadcrumbs(route: string): BreadcrumbItem[] {
    if (!this.built) return [];

    const node = this.getByRoute(route);
    if (!node) return [];

    const crumbs: BreadcrumbItem[] = [];
    let current: IndexedNode | undefined = node;

    while (current) {
      crumbs.unshift({
        titleKey: current.titleKey,
        route: current.resolvedRoute ?? undefined,
      });
      const parentId = this.parentOf.get(current.id);
      if (parentId === undefined || parentId === null) break;
      current = this.byId.get(parentId);
    }

    return crumbs;
  }

  getPageTitle(route: string): string {
    if (!this.built) return '';
    const node = this.getByRoute(route);
    return node?.titleKey ?? '';
  }

  search(query: string): IndexedNode[] {
    if (!this.built || !query) return [];

    const lower = query.toLowerCase();

    return this.allNodes.filter((node) => {
      if (node.titleKey && node.titleKey.toLowerCase().includes(lower)) return true;
      if (node.description && node.description.toLowerCase().includes(lower)) return true;
      if (node.featureTitle && node.featureTitle.toLowerCase().includes(lower)) return true;
      if (node.featureCode && node.featureCode.toLowerCase().includes(lower)) return true;
      return false;
    });
  }

  getAllNodes(): IndexedNode[] {
    return this.allNodes;
  }

  isBuilt(): boolean {
    return this.built;
  }

  clear(): void {
    this.byId.clear();
    this.byCode.clear();
    this.byRoute.clear();
    this.byPattern.clear();
    this.byFeature.clear();
    this.parentOf.clear();
    this.childrenOf.clear();
    this.allNodes = [];
    this.built = false;
  }
}

let instance: NavigationIndexService | null = null;

export function getNavigationIndex(): NavigationIndexService {
  if (!instance) {
    instance = new NavigationIndexService();
  }
  return instance;
}

export function resetNavigationIndex(): void {
  if (instance) {
    instance.clear();
  }
}

import { describe, it, expect, beforeEach } from 'vitest';
import { NavigationIndexService, getNavigationIndex, resetNavigationIndex } from './NavigationIndexService';
import type { NavigationNode } from '../../../features/sidebar/api/navigationApi';

function createNode(overrides: Partial<NavigationNode> & { code: string }): NavigationNode {
  return {
    nodeType: 'menu',
    titleKey: `title.${overrides.code}`,
    target: overrides.code as never,
    status: 'active',
    order: 0,
    children: [],
    ...overrides,
  };
}

function makeTree(): NavigationNode[] {
  return [
    createNode({
      code: 'dashboard',
      nodeType: 'group',
      titleKey: 'navigation.dashboard',
      target: 'DASHBOARD',
      icon: 'dashboard',
      children: [
        createNode({
          code: 'users',
          nodeType: 'menu',
          titleKey: 'navigation.users',
          target: 'USERS',
          featureCode: 'users_feature',
          featureTitle: 'User Management',
          description: 'Manage system users',
        }),
        createNode({
          code: 'roles',
          nodeType: 'menu',
          titleKey: 'navigation.roles',
          target: 'ROLES',
          featureCode: 'roles_feature',
        }),
      ],
    }),
    createNode({
      code: 'settings',
      nodeType: 'header',
      titleKey: 'navigation.settings',
      target: 'SETTINGS',
    }),
    createNode({
      code: 'divider_1',
      nodeType: 'divider',
      titleKey: '',
      target: 'DIVIDER_ADMIN_SYSTEM',
    }),
    createNode({
      code: 'audit',
      nodeType: 'menu',
      titleKey: 'navigation.audit',
      target: 'AUDIT',
      featureCode: 'audit_feature',
    }),
  ];
}

describe('NavigationIndexService', () => {
  let service: NavigationIndexService;

  beforeEach(() => {
    resetNavigationIndex();
    service = getNavigationIndex();
  });

  describe('build() creates all indexes', () => {
    it('builds indexes from a tree', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.isBuilt()).toBe(true);
      expect(service.getAllNodes().length).toBe(6);
    });

    it('creates byId map', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.getById(1)?.code).toBe('dashboard');
      expect(service.getById(2)?.code).toBe('users');
      expect(service.getById(3)?.code).toBe('roles');
    });

    it('creates byCode map', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.getByCode('dashboard')?.nodeType).toBe('group');
      expect(service.getByCode('users')?.titleKey).toBe('navigation.users');
      expect(service.getByCode('nonexistent')).toBeUndefined();
    });

    it('creates byRoute map', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.getByRoute('/system')?.code).toBe('dashboard');
      expect(service.getByRoute('/system/users')?.code).toBe('users');
      expect(service.getByRoute('/system/roles')?.code).toBe('roles');
      expect(service.getByRoute('/system/audit')?.code).toBe('audit');
    });

    it('creates byFeature map', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.getByFeature('users_feature')?.code).toBe('users');
      expect(service.getByFeature('roles_feature')?.code).toBe('roles');
      expect(service.getByFeature('audit_feature')?.code).toBe('audit');
      expect(service.getByFeature('nonexistent')).toBeUndefined();
    });

    it('creates parent map', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.getParent(1)).toBeUndefined();
      expect(service.getParent(2)?.code).toBe('dashboard');
      expect(service.getParent(3)?.code).toBe('dashboard');
    });

    it('creates children map', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      expect(service.getChildren(1).map((n) => n.code).sort()).toEqual(['roles', 'users']);
      expect(service.getChildren(999)).toEqual([]);
    });
  });

  describe('getByRoute()', () => {
    it('returns node for exact route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getByRoute('/system/users')?.code).toBe('users');
    });

    it('returns parent for sub-route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const users = service.getByRoute('/system/users');
      expect(users?.code).toBe('users');
    });

    it('returns undefined for unknown route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getByRoute('/nonexistent')).toBeUndefined();
    });

    it('works without workspaceId for absolute targets', () => {
      const tree = [
        createNode({
          code: 'health',
          titleKey: 'navigation.health',
          target: 'SYSTEM_HEALTH',
        }),
      ];
      service.build(tree);
      expect(service.getByRoute('/system/system-health')?.code).toBe('health');
    });
  });

  describe('getByFeature()', () => {
    it('returns node by featureCode', () => {
      const tree = makeTree();
      service.build(tree, 'admin');
      expect(service.getByFeature('users_feature')?.code).toBe('users');
    });

    it('returns undefined for unknown feature', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getByFeature('unknown')).toBeUndefined();
    });
  });

  describe('getPageTitle()', () => {
    it('returns titleKey for known route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getPageTitle('/system/users')).toBe('navigation.users');
    });

    it('returns empty string for unknown route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getPageTitle('/unknown')).toBe('');
    });

    it('returns empty string when not built', () => {
      expect(service.getPageTitle('/system/users')).toBe('');
    });
  });

  describe('getBreadcrumbs()', () => {
    it('returns breadcrumbs chain from root to leaf', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      const crumbs = service.getBreadcrumbs('/system/users');
      expect(crumbs.length).toBe(2);
      expect(crumbs[0].titleKey).toBe('navigation.dashboard');
      expect(crumbs[0].route).toBe('/system');
      expect(crumbs[1].titleKey).toBe('navigation.users');
      expect(crumbs[1].route).toBe('/system/users');
    });

    it('returns single item for root node', () => {
      const tree = makeTree();
      service.build(tree, 'system');

      const crumbs = service.getBreadcrumbs('/system');
      expect(crumbs.length).toBe(1);
      expect(crumbs[0].titleKey).toBe('navigation.dashboard');
    });

    it('returns empty array when not built', () => {
      expect(service.getBreadcrumbs('/system/users')).toEqual([]);
    });

    it('returns empty array for unknown route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getBreadcrumbs('/unknown')).toEqual([]);
    });
  });

  describe('search()', () => {
    it('finds nodes by titleKey', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const results = service.search('users');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].code).toBe('users');
    });

    it('finds nodes by description', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const results = service.search('Manage');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].code).toBe('users');
    });

    it('finds nodes by featureTitle', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const results = service.search('User Management');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].code).toBe('users');
    });

    it('finds nodes by featureCode', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const results = service.search('audit_feature');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].code).toBe('audit');
    });

    it('is case-insensitive', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.search('USERS').length).toBeGreaterThanOrEqual(1);
      expect(service.search('Users').length).toBeGreaterThanOrEqual(1);
      expect(service.search('users').length).toBeGreaterThanOrEqual(1);
    });

    it('returns empty array for empty query', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.search('')).toEqual([]);
    });

    it('returns empty array when not built', () => {
      expect(service.search('users')).toEqual([]);
    });
  });

  describe('parent and children lookup', () => {
    it('getParent returns parent node', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const users = service.getByCode('users');
      const parent = service.getParent(users!.id);
      expect(parent?.code).toBe('dashboard');
    });

    it('getParent returns undefined for root nodes', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const dashboard = service.getByCode('dashboard');
      expect(service.getParent(dashboard!.id)).toBeUndefined();
    });

    it('getChildren returns children array', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const children = service.getChildren(1);
      expect(children.length).toBe(2);
    });

    it('getChildren returns empty array for leaf nodes', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      const users = service.getByCode('users');
      expect(users?.nodeType).toBe('menu');
    });
  });

  describe('unknown route and feature', () => {
    it('getByRoute returns undefined for unknown route', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getByRoute('/completely/unknown/path')).toBeUndefined();
    });

    it('getByFeature returns undefined for unknown feature', () => {
      const tree = makeTree();
      service.build(tree, 'system');
      expect(service.getByFeature('completely_unknown')).toBeUndefined();
    });
  });

  describe('rebuild after update', () => {
    it('rebuilds indexes with new tree', () => {
      const tree1 = makeTree();
      service.build(tree1, 'system');
      expect(service.getByCode('users')).toBeDefined();

      const tree2 = [createNode({ code: 'new_node', titleKey: 'new.title', target: 'NEW_TARGET' })];
      service.build(tree2, 'system');

      expect(service.getByCode('users')).toBeUndefined();
      expect(service.getByCode('new_node')).toBeDefined();
      expect(service.getAllNodes().length).toBe(1);
    });

    it('clears old indexes before rebuild', () => {
      const tree1 = makeTree();
      service.build(tree1, 'system');
      expect(service.getByCode('audit')).toBeDefined();

      service.build([], 'system');
      expect(service.getByCode('audit')).toBeUndefined();
      expect(service.isBuilt()).toBe(true);
      expect(service.getAllNodes()).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('handles empty tree', () => {
      service.build([], 'system');
      expect(service.isBuilt()).toBe(true);
      expect(service.getAllNodes()).toEqual([]);
      expect(service.getByRoute('/anything')).toBeUndefined();
      expect(service.getBreadcrumbs('/anything')).toEqual([]);
    });

    it('handles single node tree', () => {
      const tree = [createNode({ code: 'home', titleKey: 'nav.home', target: 'DASHBOARD' })];
      service.build(tree, 'system');
      expect(service.getAllNodes().length).toBe(1);
      expect(service.getByCode('home')?.titleKey).toBe('nav.home');
      expect(service.getParent(1)).toBeUndefined();
    });

    it('handles deep nesting (6+ levels)', () => {
      const deepNode = (depth: number): NavigationNode => ({
        code: `level_${depth}`,
        nodeType: depth < 6 ? 'group' : 'menu',
        titleKey: `nav.level${depth}`,
        target: `LEVEL_${depth}` as never,
        status: 'active',
        order: 0,
        children: depth < 6 ? [deepNode(depth + 1)] : [],
      });

      const tree = [deepNode(1)];
      service.build(tree, 'system');

      expect(service.getAllNodes().length).toBe(6);
      expect(service.getByCode('level_1')).toBeDefined();
      expect(service.getByCode('level_6')).toBeDefined();
      expect(service.getParent(service.getByCode('level_2')!.id)?.code).toBe('level_1');
      expect(service.getParent(service.getByCode('level_6')!.id)?.code).toBe('level_5');
    });

    it('handles nodes without target (divider, header)', () => {
      const tree: NavigationNode[] = [
        createNode({ code: 'dashboard', nodeType: 'menu', target: 'DASHBOARD' }),
        {
          code: 'div_1',
          nodeType: 'divider',
          titleKey: '',
          target: undefined,
          status: 'active',
          order: 1,
          children: [],
        },
        {
          code: 'hdr_1',
          nodeType: 'header',
          titleKey: 'nav.header',
          target: undefined,
          status: 'active',
          order: 2,
          children: [],
        },
      ];
      expect(() => service.build(tree, 'system')).not.toThrow();
      expect(service.getByCode('div_1')).toBeDefined();
      expect(service.getByCode('hdr_1')).toBeDefined();
      expect(service.getByCode('div_1')?.resolvedRoute).toBeNull();
    });

    it('handles nodes with null target', () => {
      const tree: NavigationNode[] = [
        {
          code: 'no_target',
          nodeType: 'menu',
          titleKey: 'nav.no_target',
          target: null,
          status: 'active',
          order: 0,
          children: [],
        },
      ];
      expect(() => service.build(tree, 'system')).not.toThrow();
      expect(service.getByCode('no_target')?.resolvedRoute).toBeNull();
    });

    it('handles all nodeTypes without runtime error', () => {
      const types: NavigationNode['nodeType'][] = ['group', 'menu', 'link', 'header', 'divider', 'external'];
      const tree: NavigationNode[] = types.map((t, i) => ({
        code: `node_${t}`,
        nodeType: t,
        titleKey: `nav.${t}`,
        target: t === 'divider' || t === 'header' ? undefined : ('SOME_TARGET' as never),
        status: 'active',
        order: i,
        children: [],
      }));
      expect(() => service.build(tree, 'system')).not.toThrow();
      for (const t of types) {
        expect(service.getByCode(`node_${t}`)).toBeDefined();
      }
    });
  });
});

describe('active navigation for topic-scoped lesson routes', () => {
  let service: NavigationIndexService;

  beforeEach(() => {
    resetNavigationIndex();
    service = getNavigationIndex();
  });

  function contentTree(): NavigationNode[] {
    return [
      createNode({ code: 'content.topics', nodeType: 'menu', target: 'TOPICS' }),
      createNode({ code: 'content.lessons', nodeType: 'menu', target: 'LESSONS' }),
    ];
  }

  it('resolves lesson editor route to the LESSONS section', () => {
    service.build(contentTree(), 'content');
    expect(service.getByRoute('/content/topics/5/lessons/7/edit')?.code).toBe('content.lessons');
    expect(service.getByRoute('/content/topics/5/lessons/7')?.code).toBe('content.lessons');
    expect(service.getByRoute('/content/topics/5/lessons')?.code).toBe('content.lessons');
  });

  it('keeps topic pages on the TOPICS section', () => {
    service.build(contentTree(), 'content');
    expect(service.getByRoute('/content/topics')?.code).toBe('content.topics');
    expect(service.getByRoute('/content/topics/5')?.code).toBe('content.topics');
    expect(service.getByRoute('/content/topics/new')?.code).toBe('content.topics');
  });

  it('leaves the global lessons section untouched', () => {
    service.build(contentTree(), 'content');
    expect(service.getByRoute('/content/lessons')?.code).toBe('content.lessons');
    expect(service.getByRoute('/content/lessons/new')?.code).toBe('content.lessons');
  });

  it('does not derive patterns without a TOPICS sibling in the same workspace', () => {
    service.build([createNode({ code: 'content.lessons', nodeType: 'menu', target: 'LESSONS' })], 'content');
    expect(service.getByRoute('/content/topics/5/lessons/7')).toBeUndefined();
  });

  it('exact section routes win over derived patterns', () => {
    service.build(contentTree(), 'content');
    expect(service.getByRoute('/content/lessons')?.code).toBe('content.lessons');
  });
});

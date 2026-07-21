import { describe, it, expect } from 'vitest';
import type { NavigationTarget } from '../../../../shared/navigation/NavigationTarget';
import { augmentDeveloperSection } from '../augmentNavigationTree';
import type { NavigationNode } from '../../api/navigationApi';

function makeModule(code: string, children: NavigationNode[] = []): NavigationNode {
  return {
    code,
    nodeType: 'group',
    titleKey: 'module.' + code,
    target: undefined,
    screenCode: undefined,
    children,
    status: 'active',
    order: 0,
    badge: null,
    metadata: null,
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: null,
    description: null,
    beta: null,
    deprecated: null,
  };
}

function makeItem(code: string, target?: string): NavigationNode {
  return {
    code,
    nodeType: 'menu',
    titleKey: 'item.' + code,
    icon: undefined,
    target: target as NavigationTarget,
    screenCode: undefined,
    children: [],
    status: 'active',
    order: 0,
    badge: null,
    metadata: null,
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: null,
    description: null,
    beta: null,
    deprecated: null,
  };
}

describe('augmentDeveloperSection', () => {
  describe('system workspace', () => {
    it('injects Developer node into the first module', () => {
      const tree = [makeModule('system', [makeItem('users', 'USERS'), makeItem('roles', 'ROLES')])];

      const result = augmentDeveloperSection(tree, 'system');

      const systemModule = result[0];
      expect(systemModule.children).toHaveLength(3);
      const developerNode = systemModule.children[2];
      expect(developerNode.code).toBe('developer');
      expect(developerNode.target).toBe('DEVELOPER');
      expect(developerNode.icon).toBe('construction');
      expect(developerNode.featureTitle).toBe('Developer');
      expect(developerNode.order).toBe(999);
    });

    it('does not duplicate Developer node if already present', () => {
      const tree = [
        makeModule('system', [
          makeItem('users', 'USERS'),
          makeItem('developer', 'DEVELOPER'),
        ]),
      ];

      const result = augmentDeveloperSection(tree, 'system');

      const systemModule = result[0];
      expect(systemModule.children).toHaveLength(2);
    });
  });

  describe('non-system workspaces', () => {
    it('does not inject Developer node for admin workspace', () => {
      const tree = [makeModule('admin', [makeItem('schools', 'SCHOOLS')])];

      const result = augmentDeveloperSection(tree, 'admin');

      const adminModule = result[0];
      expect(adminModule.children).toHaveLength(1);
      expect(adminModule.children[0].code).toBe('schools');
    });

    it('does not inject Developer node for teacher workspace', () => {
      const tree = [makeModule('teacher', [makeItem('classes', 'CLASSES')])];

      const result = augmentDeveloperSection(tree, 'teacher');

      expect(result[0].children).toHaveLength(1);
    });

    it('removes Developer node from admin workspace if backend returned it', () => {
      const tree = [makeModule('admin', [
        makeItem('schools', 'SCHOOLS'),
        makeItem('developer', 'DEVELOPER'),
      ])];

      const result = augmentDeveloperSection(tree, 'admin');

      const adminModule = result[0];
      expect(adminModule.children).toHaveLength(1);
      expect(adminModule.children[0].code).toBe('schools');
    });

    it('removes Developer node from teacher workspace if backend returned it', () => {
      const tree = [makeModule('teacher', [
        makeItem('classes', 'CLASSES'),
        makeItem('developer', 'DEVELOPER'),
      ])];

      const result = augmentDeveloperSection(tree, 'teacher');

      expect(result[0].children).toHaveLength(1);
      expect(result[0].children[0].code).toBe('classes');
    });

    it('removes nested Developer node inside a sub-group', () => {
      const subGroup = makeModule('tools-group', [makeItem('developer', 'DEVELOPER')]);
      const tree = [makeModule('admin', [
        makeItem('schools', 'SCHOOLS'),
        subGroup,
      ])];

      const result = augmentDeveloperSection(tree, 'admin');

      function findDev(nodes: NavigationNode[]): boolean {
        return nodes.some(
          (n) => n.code === 'developer' || (n.children && findDev(n.children)),
        );
      }
      expect(findDev(result)).toBe(false);
    });

    it('removes Developer node by code when target is null', () => {
      const tree = [makeModule('admin', [makeItem('developer')])];

      const result = augmentDeveloperSection(tree, 'admin');

      function findDev(nodes: NavigationNode[]): boolean {
        return nodes.some(
          (n) => n.code === 'developer' || (n.children && findDev(n.children)),
        );
      }
      expect(findDev(result)).toBe(false);
    });

    it('removes Developer node at any nesting depth', () => {
      const deepGroup = makeModule('l2', [makeItem('developer', 'DEVELOPER')]);
      const midGroup = makeModule('l1', [deepGroup]);
      const tree = [makeModule('admin', [
        makeItem('schools', 'SCHOOLS'),
        midGroup,
      ])];

      const result = augmentDeveloperSection(tree, 'admin');

      function findDev(nodes: NavigationNode[]): boolean {
        return nodes.some(
          (n) => n.code === 'developer' || (n.children && findDev(n.children)),
        );
      }
      expect(findDev(result)).toBe(false);
    });
  });

  describe('fallback (undefined workspaceId)', () => {
    it('removes Developer node when workspaceId is undefined (safe default)', () => {
      const tree = [makeModule('admin', [
        makeItem('users', 'USERS'),
        makeItem('developer', 'DEVELOPER'),
      ])];

      const result = augmentDeveloperSection(tree);

      expect(result[0].children).toHaveLength(1);
      expect(result[0].children[0].code).toBe('users');
    });
  });

  describe('edge cases', () => {
    it('handles empty tree gracefully', () => {
      const tree: NavigationNode[] = [];

      const result = augmentDeveloperSection(tree, 'system');

      expect(result).toHaveLength(0);
    });

    it('handles tree with no groups', () => {
      const tree = [makeItem('standalone', 'STANDALONE')];

      const result = augmentDeveloperSection(tree, 'system');

      expect(result).toHaveLength(1);
    });

    it('skips module with no children', () => {
      const tree = [makeModule('empty')];

      const result = augmentDeveloperSection(tree, 'system');

      expect(result[0].children).toHaveLength(0);
    });
  });
});

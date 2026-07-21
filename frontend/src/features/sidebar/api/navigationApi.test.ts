import { describe, it, expect } from 'vitest';
import { normalizeNode, type NavigationNode } from './navigationApi';

function makeNode(overrides: Partial<NavigationNode> & { code: string }): NavigationNode {
  return {
    nodeType: 'menu',
    titleKey: `title.${overrides.code}`,
    target: undefined,
    status: 'active',
    order: 0,
    children: [],
    ...overrides,
  };
}

describe('normalizeNode', () => {
  it('promotes screenCode to target when target is undefined', () => {
    const node = makeNode({ code: 'USERS', screenCode: 'USERS' });
    expect(node.target).toBeUndefined();
    normalizeNode(node);
    expect(node.target).toBe('USERS');
  });

  it('promotes screenCode to target when target is null', () => {
    const node = makeNode({ code: 'USERS', target: null, screenCode: 'USERS' });
    normalizeNode(node);
    expect(node.target).toBe('USERS');
  });

  it('keeps existing target when both target and screenCode are present', () => {
    const node = makeNode({ code: 'USERS', target: 'USERS', screenCode: 'USERS_OLD' });
    normalizeNode(node);
    expect(node.target).toBe('USERS');
  });

  it('keeps target undefined when neither target nor screenCode are set', () => {
    const node = makeNode({ code: 'divider_1', nodeType: 'divider' });
    normalizeNode(node);
    expect(node.target).toBeUndefined();
  });

  it('recursively normalizes children', () => {
    const child = makeNode({ code: 'USERS', screenCode: 'USERS' });
    const parent = makeNode({ code: 'group_1', nodeType: 'group', children: [child] });
    normalizeNode(parent);
    expect(child.target).toBe('USERS');
  });

  it('normalizes deeply nested nodes', () => {
    const leaf = makeNode({ code: 'DEEP', screenCode: 'DEEP' });
    const mid = makeNode({ code: 'mid', nodeType: 'group', children: [leaf] });
    const root = makeNode({ code: 'root', nodeType: 'group', children: [mid] });
    normalizeNode(root);
    expect(leaf.target).toBe('DEEP');
  });

  it('keeps SYS_DASHBOARD as-is when it is a valid NavigationTarget', () => {
    const node = makeNode({ code: 'SYS_OVERVIEW', screenCode: 'SYS_DASHBOARD' });
    normalizeNode(node);
    expect(node.target).toBe('SYS_DASHBOARD');
  });

  it('keeps SYS_DASHBOARD target directly when already set', () => {
    const node = makeNode({ code: 'SYS_OVERVIEW', target: 'SYS_DASHBOARD' as never });
    normalizeNode(node);
    expect(node.target).toBe('SYS_DASHBOARD');
  });

  it('keeps CONTENT_ prefixed target as-is (already valid)', () => {
    const node = makeNode({ code: 'CONTENT_DASHBOARD', target: 'CONTENT_DASHBOARD' as never });
    normalizeNode(node);
    expect(node.target).toBe('CONTENT_DASHBOARD');
  });
});

import { describe, it, expect } from 'vitest';
import { NavigationLabelResolver, type LabelableNode } from './NavigationLabelResolver';

function makeT(translations: Record<string, string>) {
  return (key: string): string => translations[key] ?? key;
}

describe('NavigationLabelResolver', () => {
  describe('resolveLabel', () => {
    it('returns translated titleKey when translation exists', () => {
      const t = makeT({ 'navigation.users': 'Пользователи' });
      const node: LabelableNode = { titleKey: 'navigation.users', code: 'users' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Пользователи');
    });

    it('falls back to title when titleKey has no translation', () => {
      const t = makeT({});
      const node: LabelableNode = {
        titleKey: 'unknown.key',
        title: 'Предметы по классам',
        code: 'PROGRAM_GRADE_SUBJECTS',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Предметы по классам');
    });

    it('falls back to featureTitle when titleKey and title are absent', () => {
      const t = makeT({});
      const node: LabelableNode = {
        featureTitle: 'User Management',
        code: 'users',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('User Management');
    });

    it('returns code as fallback when titleKey, title and featureTitle are absent', () => {
      const t = makeT({});
      const node: LabelableNode = { code: 'SYS_DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('SYS_DASHBOARD');
    });

    it('validates featureTitle also through i18n before using as-is', () => {
      const t = makeT({ 'User Management': 'Управление пользователями' });
      const node: LabelableNode = {
        titleKey: 'unknown.key',
        featureTitle: 'User Management',
        code: 'users',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Управление пользователями');
    });

    it('returns empty code as fallback when all fallbacks are empty', () => {
      const t = makeT({});
      const node: LabelableNode = { code: '' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('');
    });

    it('returns translated titleKey even when title exists', () => {
      const t = makeT({ 'navigation.roles': 'Роли' });
      const node: LabelableNode = {
        titleKey: 'navigation.roles',
        title: 'Role Management',
        code: 'roles',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Роли');
    });

    it('returns title before featureTitle', () => {
      const t = makeT({});
      const node: LabelableNode = {
        title: 'Backend Title',
        featureTitle: 'Legacy Title',
        code: 'code',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Backend Title');
    });

    it('checks if code itself is a valid translation key', () => {
      const t = makeT({ SYS_DASHBOARD: 'Главная панель' });
      const node: LabelableNode = { code: 'SYS_DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Главная панель');
    });

    it('never returns the raw titleKey to the user', () => {
      const t = makeT({});
      const node: LabelableNode = { titleKey: 'menu.sys_dashboard', code: 'SYS_DASHBOARD' };
      const result = NavigationLabelResolver.resolveLabel(node, t);
      expect(result).not.toBe('menu.sys_dashboard');
      expect(result).not.toBe('Sys Dashboard');
      expect(result).toBe('SYS_DASHBOARD');
    });
  });

  describe('resolveRaw', () => {
    it('returns translated string when key exists', () => {
      const t = makeT({ 'navigation.search': 'Поиск...' });
      expect(NavigationLabelResolver.resolveRaw('navigation.search', t)).toBe('Поиск...');
    });

    it('returns key when translation missing', () => {
      const t = makeT({});
      expect(NavigationLabelResolver.resolveRaw('navigation.search', t)).toBe('navigation.search');
    });
  });

  describe('isTranslationAvailable', () => {
    it('returns true when translation exists', () => {
      const t = makeT({ 'common.logout': 'Выйти' });
      expect(NavigationLabelResolver.isTranslationAvailable('common.logout', t)).toBe(true);
    });

    it('returns false when translation missing', () => {
      const t = makeT({});
      expect(NavigationLabelResolver.isTranslationAvailable('missing.key', t)).toBe(false);
    });

    it('returns false for empty key', () => {
      const t = makeT({});
      expect(NavigationLabelResolver.isTranslationAvailable('', t)).toBe(false);
    });
  });
});

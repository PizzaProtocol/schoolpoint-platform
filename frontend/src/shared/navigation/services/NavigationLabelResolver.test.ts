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

    it('returns null when titleKey has no translation', () => {
      const t = makeT({});
      const node: LabelableNode = {
        titleKey: 'unknown.key',
        title: 'Предметы по классам',
        code: 'PROGRAM_GRADE_SUBJECTS',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
    });

    it('never falls back to the raw backend title', () => {
      const t = makeT({});
      const node: LabelableNode = {
        titleKey: 'menu.audit_log',
        title: 'Audit Log',
        code: 'AUDIT_LOG',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
    });

    it('returns null when titleKey and featureTitle are absent', () => {
      const t = makeT({});
      const node: LabelableNode = {
        featureTitle: 'User Management',
        code: 'users',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
    });

    it('returns null when code has no translation', () => {
      const t = makeT({});
      const node: LabelableNode = { code: 'SYS_DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
    });

    it('resolves featureTitle through i18n when it is a key', () => {
      const t = makeT({ 'User Management': 'Управление пользователями' });
      const node: LabelableNode = {
        titleKey: 'unknown.key',
        featureTitle: 'User Management',
        code: 'users',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Управление пользователями');
    });

    it('returns null for empty code', () => {
      const t = makeT({});
      const node: LabelableNode = { code: '' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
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

    it('maps backend menu.* snake_case titleKey to navigation.* translation', () => {
      const t = makeT({ 'navigation.myDashboard': 'Обзор системы' });
      const node: LabelableNode = {
        titleKey: 'menu.my_dashboard',
        title: 'My Dashboard',
        code: 'MY_DASHBOARD',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Обзор системы');
    });

    it('keeps backend menu.* titleKey translated for dictionary module', () => {
      const t = makeT({ 'navigation.dictionaries': 'Справочники' });
      const node: LabelableNode = {
        titleKey: 'menu.dictionaries',
        title: 'Dictionaries',
        code: 'DICTIONARIES',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Справочники');
    });

    it('prefers a direct menu.* translation over the navigation.* alias', () => {
      const t = makeT({ 'menu.dashboard': 'Главная', 'navigation.dashboard': 'Дашборд' });
      const node: LabelableNode = { titleKey: 'menu.dashboard', code: 'DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Главная');
    });

    it('resolves system navigation module keys through navigation.*', () => {
      const t = makeT({ 'navigation.sysDashboard': 'Панель системы', 'navigation.sysOverview': 'Обзор системы' });
      const dashboard: LabelableNode = { titleKey: 'menu.sys_dashboard', code: 'SYS_DASHBOARD' };
      const overview: LabelableNode = { titleKey: 'menu.sys_overview', code: 'SYS_OVERVIEW' };
      expect(NavigationLabelResolver.resolveLabel(dashboard, t)).toBe('Панель системы');
      expect(NavigationLabelResolver.resolveLabel(overview, t)).toBe('Обзор системы');
    });

    it('resolves system submenu keys through navigation.groups.* namespace', () => {
      const t = makeT({ 'navigation.groups.systemDashboard': 'Системная панель' });
      const node: LabelableNode = { titleKey: 'menu.sys_dashboard', code: 'SYS_DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Системная панель');
    });

    it('resolves audit and system config labels', () => {
      const t = makeT({ 'navigation.auditLog': 'Журнал аудита', 'navigation.systemConfig': 'Конфигурация системы' });
      expect(NavigationLabelResolver.resolveLabel({ titleKey: 'menu.audit_log', code: 'AUDIT_LOG' }, t)).toBe('Журнал аудита');
      expect(NavigationLabelResolver.resolveLabel({ titleKey: 'menu.system_config', code: 'SYSTEM_CONFIG' }, t)).toBe('Конфигурация системы');
    });

    it('resolves code-based navigation keys for nodes without titleKey', () => {
      const t = makeT({ 'navigation.sysAdministration': 'Администрирование системы' });
      const node: LabelableNode = { code: 'SYS_ADMINISTRATION' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Администрирование системы');
    });

    it('checks if code itself is a valid translation key', () => {
      const t = makeT({ SYS_DASHBOARD: 'Главная панель' });
      const node: LabelableNode = { code: 'SYS_DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBe('Главная панель');
    });

    it('returns null instead of the raw titleKey', () => {
      const t = makeT({});
      const node: LabelableNode = { titleKey: 'menu.sys_dashboard', code: 'SYS_DASHBOARD' };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
    });

    it('does not resolve non-translatable featureTitle to raw text', () => {
      const t = makeT({});
      const node: LabelableNode = {
        titleKey: 'menu.developer',
        featureTitle: 'Developer',
        code: 'developer',
      };
      expect(NavigationLabelResolver.resolveLabel(node, t)).toBeNull();
    });
  });

  describe('resolveRaw', () => {
    it('returns translated string when key exists', () => {
      const t = makeT({ 'navigation.search': 'Поиск...' });
      expect(NavigationLabelResolver.resolveRaw('navigation.search', t)).toBe('Поиск...');
    });

    it('aliases menu.* keys through navigation.*', () => {
      const t = makeT({ 'navigation.sysDashboard': 'Панель системы' });
      expect(NavigationLabelResolver.resolveRaw('menu.sys_dashboard', t)).toBe('Панель системы');
    });

    it('returns key when translation is missing', () => {
      const t = makeT({});
      expect(NavigationLabelResolver.resolveRaw('navigation.search', t)).toBe('navigation.search');
    });
  });

  describe('isTranslationAvailable', () => {
    it('returns true when translation exists', () => {
      const t = makeT({ 'common.logout': 'Выйти' });
      expect(NavigationLabelResolver.isTranslationAvailable('common.logout', t)).toBe(true);
    });

    it('returns false when translation is missing', () => {
      const t = makeT({});
      expect(NavigationLabelResolver.isTranslationAvailable('missing.key', t)).toBe(false);
    });

    it('returns false for empty key', () => {
      const t = makeT({});
      expect(NavigationLabelResolver.isTranslationAvailable('', t)).toBe(false);
    });
  });
});
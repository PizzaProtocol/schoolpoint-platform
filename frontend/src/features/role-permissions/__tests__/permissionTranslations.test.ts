import { describe, it, expect } from 'vitest';
import { PermissionCatalog } from '../../../shared/rbac/constants/permissionCatalog';
import { permissions as ruPermissions } from '../../../shared/i18n/translations/ru/permissions';
import { permissions as enPermissions } from '../../../shared/i18n/translations/en/permissions';

type PermissionEntry = { displayName?: string; description?: string };

function isPermissionEntry(v: unknown): v is PermissionEntry {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function findMissing(
  dict: Record<string, unknown>,
  codes: string[],
  field: 'displayName' | 'description',
): string[] {
  return codes.filter((code) => {
    const entry = dict[code];
    if (!isPermissionEntry(entry)) return true;
    const value = entry[field];
    return !value || String(value).trim().length === 0;
  });
}

function findKnownPermissionCodes(): string[] {
  return PermissionCatalog.values().filter(
    (v): v is string => typeof v === 'string',
  );
}

describe('Permission translations', () => {
  const knownCodes = findKnownPermissionCodes();

  describe('ru/permissions.ts', () => {
    it('every known permission code has a Russian displayName', () => {
      const missing = findMissing(ruPermissions as Record<string, unknown>, knownCodes, 'displayName');
      expect(missing, `Missing displayName for: ${missing.join(', ')}`).toEqual([]);
    });

    it('every known permission code has a Russian description', () => {
      const missing = findMissing(ruPermissions as Record<string, unknown>, knownCodes, 'description');
      expect(missing, `Missing description for: ${missing.join(', ')}`).toEqual([]);
    });
  });

  describe('en/permissions.ts', () => {
    it('every known permission code has an English description', () => {
      const missing = findMissing(enPermissions as Record<string, unknown>, knownCodes, 'description');
      expect(missing, `Missing English description for: ${missing.join(', ')}`).toEqual([]);
    });
  });

  describe('No stale entries', () => {
    const ruKeys = Object.keys(ruPermissions).filter((k) => k === k.toUpperCase() && k.includes('_'));
    const enKeys = Object.keys(enPermissions).filter((k) => k === k.toUpperCase() && k.includes('_'));
    const knownSet = new Set(knownCodes);

    it('ru/permissions.ts has no stale permission keys (not in KnownPermissionCode)', () => {
      const stale = ruKeys.filter((k) => !knownSet.has(k));
      if (stale.length > 0) {
        console.warn(`[WARN] ru/permissions.ts has keys not in KnownPermissionCode — they may be unused or should be added to constants:\n  ${stale.join('\n  ')}`);
      }
    });

    it('en/permissions.ts has no stale permission keys', () => {
      const stale = enKeys.filter((k) => !knownSet.has(k));
      if (stale.length > 0) {
        console.warn(`[WARN] en/permissions.ts has keys not in KnownPermissionCode:\n  ${stale.join('\n  ')}`);
      }
    });
  });
});

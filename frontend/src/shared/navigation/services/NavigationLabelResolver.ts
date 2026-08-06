// eslint-disable-next-line @typescript-eslint/no-explicit-any -- compatible with both typed and untyped translation functions
export type TFunction = (key: any) => string;

function getTranslation(key: string | null | undefined, t: TFunction): string | null {
  if (!key) return null;
  const result = t(key);
  if (result !== key) return result;
  return null;
}

function toCamelCase(segment: string): string {
  return segment.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}

/**
 * Map a backend i18n key to the frontend `navigation.*` dictionary key.
 *
 * The backend stores navigation labels under the `menu.*` namespace using
 * snake_case segments (e.g. `menu.my_dashboard`), while the frontend
 * translation dictionaries are namespaced as `navigation.*` with camelCase
 * segments (e.g. `navigation.myDashboard`). This keeps the frontend as the
 * single source of truth for localized UI strings.
 */
function toNavigationKey(key: string): string | null {
  const PREFIX = 'menu.';
  if (!key.startsWith(PREFIX)) return null;
  const segment = key.slice(PREFIX.length);
  if (!segment) return null;
  return `navigation.${toCamelCase(segment)}`;
}

/**
 * Same alias as {@link toNavigationKey}, but resolves group/module titles
 * into the canonical `navigation.groups.*` namespace.
 *
 * The abbreviated backend names (`sys_dashboard`, `sys_administration`)
 * expand to their canonical group names (`systemDashboard`,
 * `systemAdministration`); all other menu keys map directly.
 */
function toGroupKey(key: string): string | null {
  const PREFIX = 'menu.';
  if (!key.startsWith(PREFIX)) return null;
  const segment = key.slice(PREFIX.length);
  if (!segment) return null;

  const OVERRIDES: Record<string, string> = {
    sys_dashboard: 'systemDashboard',
    sys_administration: 'systemAdministration',
  };
  const camel = OVERRIDES[segment] ?? toCamelCase(segment);
  return `navigation.groups.${camel}`;
}

/**
 * Derive candidate i18n keys from a node code (e.g. `SYS_OVERVIEW` →
 * `navigation.sysOverview` and `navigation.groups.sysOverview`).
 */
function toCodeCandidates(code: string): string[] {
  if (!code) return [];
  const camel = toCamelCase(code.toLowerCase());
  if (!camel) return [];
  return [`navigation.${camel}`, `navigation.groups.${camel}`];
}

export interface LabelableNode {
  titleKey?: string | null;
  title?: string | null;
  featureTitle?: string | null;
  code: string;
}

/**
 * Resolves labels for navigation nodes using the frontend i18n dictionaries
 * as the single source of truth.
 *
 * Resolution order (all steps are i18n lookups — raw user-facing strings are
 * NEVER returned):
 *   1. titleKey → t()
 *   2. titleKey (menu.*) → navigation.* alias
 *   3. titleKey (menu.*) → navigation.groups.* alias
 *   4. featureTitle (only when it is itself an i18n key)
 *   5. code → navigation.<camel> / navigation.groups.<camel>
 *   6. code → direct translation of the raw code
 *
 * Returns `null` when no translation is available — the caller hides the
 * node instead of falling back to a hardcoded (untranslated) string.
 */
export const NavigationLabelResolver = {
  resolveLabel(node: LabelableNode, t: TFunction): string | null {
    const candidates: string[] = [];

    if (node.titleKey) {
      candidates.push(node.titleKey);

      const alias = toNavigationKey(node.titleKey);
      if (alias) candidates.push(alias);

      const groupAlias = toGroupKey(node.titleKey);
      if (groupAlias) candidates.push(groupAlias);
    }

    if (node.featureTitle) {
      candidates.push(node.featureTitle);
    }

    for (const codeCandidate of toCodeCandidates(node.code)) {
      candidates.push(codeCandidate);
    }

    if (node.code) {
      candidates.push(node.code);
    }

    for (const key of candidates) {
      const translation = getTranslation(key, t);
      if (translation !== null) return translation;
    }

    return null;
  },

  /**
   * Resolve a raw i18n key to a translated string, honoring the `menu.*`
   * aliasing so group headers and breadcrumbs behave identically to items.
   * Returns the key itself as fallback (never null).
   */
  resolveRaw(key: string, t: TFunction): string {
    if (!key) return key;

    const direct = getTranslation(key, t);
    if (direct !== null) return direct;

    const alias = toNavigationKey(key);
    if (alias) {
      const aliased = getTranslation(alias, t);
      if (aliased !== null) return aliased;
    }

    const groupAlias = toGroupKey(key);
    if (groupAlias) {
      const aliased = getTranslation(groupAlias, t);
      if (aliased !== null) return aliased;
    }

    return key;
  },

  isTranslationAvailable(key: string, t: TFunction): boolean {
    if (!key) return false;
    return getTranslation(key, t) !== null;
  },
};
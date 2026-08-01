// eslint-disable-next-line @typescript-eslint/no-explicit-any -- compatible with both typed and untyped translation functions
export type TFunction = (key: any) => string;

function getTranslation(key: string, t: TFunction): string | null {
  const result = t(key);
  if (result !== key) return result;
  return null;
}

export interface LabelableNode {
  titleKey?: string | null;
  title?: string | null;
  featureTitle?: string | null;
  code: string;
}

export const NavigationLabelResolver = {
  /**
   * Resolve a display label for a navigation node.
   *
   * Priority:
   *   1. titleKey → i18n translation (localized)
   *   2. title (pre-resolved label from backend)
   *   3. featureTitle (legacy backend field, raw or i18n key)
   *   4. code → i18n translation
   *   5. code (raw, as last resort)
   *
   * Never returns null for displayable nodes. A missing translation
   * must NOT make navigation items invisible.
   */
  resolveLabel(node: LabelableNode, t: TFunction): string {
    if (node.titleKey) {
      const translation = getTranslation(node.titleKey, t);
      if (translation !== null) return translation;
    }

    if (node.title) {
      return node.title;
    }

    if (node.featureTitle) {
      const translation = getTranslation(node.featureTitle, t);
      if (translation !== null) return translation;
      return node.featureTitle;
    }

    const codeTranslation = getTranslation(node.code, t);
    if (codeTranslation !== null) return codeTranslation;

    return node.code;
  },

  /**
   * Resolve a raw i18n key to a translated string.
   * Returns the key itself as fallback (never null).
   */
  resolveRaw(key: string, t: TFunction): string {
    const translation = getTranslation(key, t);
    if (translation !== null) return translation;
    return key;
  },

  isTranslationAvailable(key: string, t: TFunction): boolean {
    if (!key) return false;
    return getTranslation(key, t) !== null;
  },
};

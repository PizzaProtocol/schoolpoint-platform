// eslint-disable-next-line @typescript-eslint/no-explicit-any -- compatible with both typed and untyped translation functions
export type TFunction = (key: any) => string;

function getTranslation(key: string, t: TFunction): string | null {
  const result = t(key);
  if (result !== key) return result;
  return null;
}

export interface LabelableNode {
  titleKey?: string | null;
  featureTitle?: string | null;
  code: string;
}

export const NavigationLabelResolver = {
  resolveLabel(node: LabelableNode, t: TFunction): string | null {
    const titleKey = node.titleKey;

    if (titleKey) {
      const translation = getTranslation(titleKey, t);
      if (translation !== null) {
        return translation;
      }
      console.warn(
        `[NavigationLabelResolver] Missing translation for titleKey="${titleKey}" ` +
          `(code="${node.code}"). Add it to the translation dictionary.`,
      );
    }

    if (node.featureTitle) {
      const translation = getTranslation(node.featureTitle, t);
      if (translation !== null) {
        return translation;
      }
      return node.featureTitle;
    }

    const codeTranslation = getTranslation(node.code, t);
    if (codeTranslation !== null) {
      return codeTranslation;
    }

    console.warn(
      `[NavigationLabelResolver] No translation or featureTitle for code="${node.code}". ` +
        `Add translation key or featureTitle in backend.`,
    );

    return null;
  },

  resolveRaw(key: string, t: TFunction): string | null {
    const translation = getTranslation(key, t);
    if (translation !== null) return translation;
    console.warn(`[NavigationLabelResolver] Missing translation for key="${key}".`);
    return null;
  },

  isTranslationAvailable(key: string, t: TFunction): boolean {
    if (!key) return false;
    return getTranslation(key, t) !== null;
  },
};

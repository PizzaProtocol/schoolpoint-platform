/**
 * Single source of truth for reading the live user accent from the DOM.
 *
 * `AccentColorManager.applyAccentColor` writes `--accent-primary` onto
 * `document.documentElement`; the app `ThemeProvider` and the scoped PDF
 * shell theme both resolve `palette.primary.main` from this variable so a
 * forced PDF theme keeps the user's accent instead of freezing the stock
 * green. Behavior-identical wherever it replaces a local copy.
 */
export const APP_ACCENT_CSS_VAR = '--accent-primary';

export const APP_ACCENT_FALLBACK = '#4ADE80';

/** Contrast candidates already used by `themes.ts` for `primary.contrastText`. */
export const ACCENT_CONTRAST_LIGHT = '#FFFFFF';
export const ACCENT_CONTRAST_DARK = '#0F172A';

const parseHexChannel = (hex: string): [number, number, number] | null => {
  const normalized = hex.trim().replace(/^#/, '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : normalized;
  if (!/^[a-fA-F0-9]{6}$/.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

const relativeLuminance = (r: number, g: number, b: number): number => {
  const linear = (channel: number): number => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

const contrastRatio = (l1: number, l2: number): number => {
  const [lighter, darker] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
};

/**
 * Pick a readable `primary.contrastText` for the given accent background.
 *
 * Chooses between the two existing design tokens (`#FFFFFF` / `#0F172A`)
 * by comparing WCAG relative contrast ratios. The accent itself is never
 * modified — only the text color. Returns the dark token for
 * unparseable input to preserve the previous behavior.
 */
export function getAccentContrastText(accentHex: string): string {
  const rgb = parseHexChannel(accentHex);
  if (!rgb) return ACCENT_CONTRAST_DARK;
  const accentLum = relativeLuminance(rgb[0], rgb[1], rgb[2]);
  const whiteLum = 1;
  const darkRgb = parseHexChannel(ACCENT_CONTRAST_DARK) ?? [15, 23, 42];
  const darkLum = relativeLuminance(darkRgb[0], darkRgb[1], darkRgb[2]);
  return contrastRatio(accentLum, whiteLum) >= contrastRatio(accentLum, darkLum)
    ? ACCENT_CONTRAST_LIGHT
    : ACCENT_CONTRAST_DARK;
}

export function readOptionalAppAccentPrimary(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const val = document.documentElement.style.getPropertyValue(APP_ACCENT_CSS_VAR);
  return val.trim() || undefined;
}

export function readAppAccentPrimary(): string {
  return readOptionalAppAccentPrimary() ?? APP_ACCENT_FALLBACK;
}

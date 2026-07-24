import type { AccentColor, AccentPalette } from '../types/preferences.types';
import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';

// Helper to convert hex to rgb string for CSS variables (e.g. "#4ADE80" -> "74, 222, 128")
const hexToRgbStr = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
    : '74, 222, 128';
};

export const ACCENT_PALETTES: Record<AccentColor, AccentPalette> = {
  GREEN: { primary: '#4ADE80', hover: '#22C55E', active: '#16A34A', soft: 'rgba(74, 222, 128, 0.12)' },
  BLUE: { primary: '#3B82F6', hover: '#2563EB', active: '#1D4ED8', soft: 'rgba(59, 130, 246, 0.12)' },
  ORANGE: { primary: '#F97316', hover: '#EA580C', active: '#C2410C', soft: 'rgba(249, 115, 22, 0.12)' },
  PURPLE: { primary: '#8B5CF6', hover: '#7C3AED', active: '#6D28D9', soft: 'rgba(139, 92, 246, 0.12)' },
  PINK: { primary: '#EC4899', hover: '#DB2777', active: '#BE185D', soft: 'rgba(236, 72, 153, 0.12)' },
  RED: { primary: '#EF4444', hover: '#DC2626', active: '#B91C1C', soft: 'rgba(239, 68, 68, 0.12)' },
};

const CSS_VARS = {
  primary: '--accent-primary',
  primaryRgb: '--accent-primary-rgb',
  hover: '--accent-primary-hover',
  active: '--accent-primary-active',
  soft: '--accent-primary-soft',
} as const;

export const applyAccentColor = (color: AccentColor): void => {
  const palette = ACCENT_PALETTES[color];
  if (!palette) return;

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEYS.ACCENT_COLOR, color);
  }

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty(CSS_VARS.primary, palette.primary);
    root.style.setProperty(CSS_VARS.primaryRgb, hexToRgbStr(palette.primary));
    root.style.setProperty(CSS_VARS.hover, palette.hover);
    root.style.setProperty(CSS_VARS.active, palette.active);
    root.style.setProperty(CSS_VARS.soft, palette.soft);
  }
};

export const initAccentColor = (): void => {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORAGE_KEYS.ACCENT_COLOR) as AccentColor;
    if (saved && ACCENT_PALETTES[saved]) {
      applyAccentColor(saved);
    } else {
      applyAccentColor('GREEN'); // Default
    }
  }
};

export const getAccentPalette = (color: AccentColor): AccentPalette =>
  ACCENT_PALETTES[color] ?? ACCENT_PALETTES.GREEN;

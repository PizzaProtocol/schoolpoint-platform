import { TEXT_HIDE_MODES } from './types';
import type { TextBlockData, TextHideMode } from './types';

const TEXT_HIDE_MODE_SET: ReadonlySet<string> = new Set<string>(TEXT_HIDE_MODES);

/** Runtime guard for untrusted persisted hideMode values. */
export function isTextHideMode(value: unknown): value is TextHideMode {
  return typeof value === 'string' && TEXT_HIDE_MODE_SET.has(value);
}

/** Safe default: missing/invalid hideMode behaves like 'none'. */
export function normalizeTextHideMode(value: unknown): TextHideMode {
  return isTextHideMode(value) ? value : 'none';
}

/**
 * Interactive hide style used by viewer/preview quick actions:
 * configured 'collapse' wins, everything else (including the legacy/missing
 * 'none') falls back to blur so every TEXT block can be hidden in one click.
 */
export type ResolvedTextHideMode = Exclude<TextHideMode, 'none'>;

export function resolveTextHideMode(value: unknown): ResolvedTextHideMode {
  return normalizeTextHideMode(value) === 'collapse' ? 'collapse' : 'blur';
}

/** Safe default: only an explicit true starts the block hidden. */
export function isTextHiddenByDefault(
  data: Pick<TextBlockData, 'hiddenByDefault'> | null | undefined,
): boolean {
  return data?.hiddenByDefault === true;
}

/** Normalized hide-mode reader for a TEXT block payload. */
export function getTextBlockHideMode(
  data: Pick<TextBlockData, 'hideMode'> | null | undefined,
): TextHideMode {
  return normalizeTextHideMode(data?.hideMode);
}

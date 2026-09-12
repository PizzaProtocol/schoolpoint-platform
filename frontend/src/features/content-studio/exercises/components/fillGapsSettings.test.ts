import { describe, it, expect } from 'vitest';
import type { PlaceholderSettings } from '../../questions/types/Question';

/**
 * FILL_GAPS placeholder settings behavioral tests.
 *
 * Tests the settings model and toggle logic used by the AnswerPanel
 * settings UI for FILL_GAPS question type.
 */

/* ── Replicate defaults from QuestionComposer.tsx ── */

const DEFAULT_PLACEHOLDER_SETTINGS: Readonly<PlaceholderSettings> = {
  caseSensitive: false,
  trimWhitespace: true,
  normalizeWhitespace: true,
  normalizeYo: true,
} as const;

/* ── Helper: simulate what the AnswerPanel does when a checkbox is toggled ── */

function toggleSetting(
  current: Record<string, PlaceholderSettings>,
  placeholderId: string,
  key: keyof PlaceholderSettings,
  value: boolean,
): Record<string, PlaceholderSettings> {
  const effective = current[placeholderId] ?? DEFAULT_PLACEHOLDER_SETTINGS;
  return {
    ...current,
    [placeholderId]: { ...effective, [key]: value },
  };
}

describe('DEFAULT_PLACEHOLDER_SETTINGS', () => {
  it('caseSensitive defaults to false', () => {
    expect(DEFAULT_PLACEHOLDER_SETTINGS.caseSensitive).toBe(false);
  });

  it('trimWhitespace defaults to true', () => {
    expect(DEFAULT_PLACEHOLDER_SETTINGS.trimWhitespace).toBe(true);
  });

  it('normalizeWhitespace defaults to true', () => {
    expect(DEFAULT_PLACEHOLDER_SETTINGS.normalizeWhitespace).toBe(true);
  });

  it('normalizeYo defaults to true', () => {
    expect(DEFAULT_PLACEHOLDER_SETTINGS.normalizeYo).toBe(true);
  });
});

describe('toggleSetting', () => {
  const settings: Record<string, PlaceholderSettings> = {};

  it('toggling caseSensitive updates only the target placeholder', () => {
    const updated = toggleSetting(settings, 'ph_1', 'caseSensitive', true);
    expect(updated.ph_1.caseSensitive).toBe(true);
    expect(updated.ph_1.trimWhitespace).toBe(true);
    expect(updated.ph_1.normalizeWhitespace).toBe(true);
    expect(updated.ph_1.normalizeYo).toBe(true);
  });

  it('toggling trimWhitespace updates only the target placeholder', () => {
    const updated = toggleSetting(settings, 'ph_1', 'trimWhitespace', false);
    expect(updated.ph_1.trimWhitespace).toBe(false);
    expect(updated.ph_1.caseSensitive).toBe(false);
  });

  it('toggling normalizeWhitespace updates only the target placeholder', () => {
    const updated = toggleSetting(settings, 'ph_1', 'normalizeWhitespace', false);
    expect(updated.ph_1.normalizeWhitespace).toBe(false);
    expect(updated.ph_1.trimWhitespace).toBe(true);
  });

  it('toggling normalizeYo updates only the target placeholder', () => {
    const updated = toggleSetting(settings, 'ph_1', 'normalizeYo', false);
    expect(updated.ph_1.normalizeYo).toBe(false);
    expect(updated.ph_1.caseSensitive).toBe(false);
  });

  it('does not modify other placeholders', () => {
    const multiSettings: Record<string, PlaceholderSettings> = {
      ph_1: { ...DEFAULT_PLACEHOLDER_SETTINGS },
      ph_2: { ...DEFAULT_PLACEHOLDER_SETTINGS, caseSensitive: true },
    };
    const updated = toggleSetting(multiSettings, 'ph_1', 'caseSensitive', true);
    expect(updated.ph_1.caseSensitive).toBe(true);
    expect(updated.ph_2.caseSensitive).toBe(true);
    expect(updated.ph_2).toEqual(multiSettings.ph_2);
  });

  it('creates a new object (immutable update)', () => {
    const original: Record<string, PlaceholderSettings> = {};
    const updated = toggleSetting(original, 'ph_1', 'caseSensitive', true);
    expect(updated).not.toBe(original);
  });

  it('uses DEFAULT_PLACEHOLDER_SETTINGS when no entry exists for the placeholder', () => {
    const updated = toggleSetting({}, 'new_ph', 'caseSensitive', true);
    expect(updated.new_ph).toEqual({
      caseSensitive: true,
      trimWhitespace: true,
      normalizeWhitespace: true,
      normalizeYo: true,
    });
  });
});

describe('FILL_GAPS settings — effective values for existing entries', () => {
  it('preserves caseSensitive=false when other settings are customized', () => {
    const custom: PlaceholderSettings = {
      caseSensitive: false,
      trimWhitespace: false,
      normalizeWhitespace: false,
      normalizeYo: false,
    };
    const settings: Record<string, PlaceholderSettings> = { ph_1: custom };
    const result = settings.ph_1 ?? DEFAULT_PLACEHOLDER_SETTINGS;
    expect(result.caseSensitive).toBe(false);
    expect(result.trimWhitespace).toBe(false);
  });

  it('settings object is per-placeholder', () => {
    const settings: Record<string, PlaceholderSettings> = {
      ph_1: { ...DEFAULT_PLACEHOLDER_SETTINGS, caseSensitive: true },
      ph_2: { ...DEFAULT_PLACEHOLDER_SETTINGS },
    };
    expect(settings.ph_1.caseSensitive).toBe(true);
    expect(settings.ph_2.caseSensitive).toBe(false);
  });
});

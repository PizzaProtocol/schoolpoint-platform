/**
 * True/False field value model (SSOT for IMAGE + PDF fill surfaces,
 * submit mapping and authoring previews).
 *
 * A TRUE_FALSE field is a tri-state box: unanswered ('') → 'T' → 'F' → ''.
 * The canonical wire values are the strings 'T' / 'F' / '' — the backend
 * normalizes them ("T"→true, "F"→false, empty→unanswered) while legacy
 * booleans keep working.
 */
export type TrueFalseValue = '' | 'T' | 'F';

/** Letter colors used inside the box: T green, F orange-red. */
export const TRUE_FALSE_COLORS = {
  T: '#16a34a',
  F: '#ea580c',
} as const;

/** Click cycle: '' → 'T' → 'F' → ''. */
export function cycleTrueFalse(current: TrueFalseValue): TrueFalseValue {
  if (current === 'T') return 'F';
  if (current === 'F') return '';
  return 'T';
}

/**
 * Normalize any stored/submitted value to the canonical tri-state.
 * Returns null for values that carry no True/False meaning.
 */
export function normalizeTrueFalse(value: unknown): TrueFalseValue | null {
  if (value == null) return '';
  if (value === true) return 'T';
  if (value === false) return 'F';
  if (typeof value !== 'string') return null;
  const s = value.trim().toUpperCase();
  if (s === '') return '';
  if (s === 'T' || s === 'TRUE') return 'T';
  if (s === 'F' || s === 'FALSE') return 'F';
  return null;
}

/** Keyboard map for a focused box: T/F letters set, Backspace/Delete clear. */
export function trueFalseKeyToValue(key: string): TrueFalseValue | null {
  const k = key.trim().toUpperCase();
  if (k === 'T' || k === 'TRUE') return 'T';
  if (k === 'F' || k === 'FALSE') return 'F';
  if (key === 'Backspace' || key === 'Delete') return '';
  return null;
}

export function isTrueFalseValue(value: unknown): value is TrueFalseValue {
  return value === '' || value === 'T' || value === 'F';
}

/**
 * System of equations constructor — pure LaTeX logic.
 *
 * A system is stored as ONE LaTeX string using the standard KaTeX
 * `cases` environment:
 *
 *   \begin{cases}
 *   2x+y=7 \\
 *   x-y=2
 *   \end{cases}
 *
 * No new block type, no backend change: every math surface already stores
 * a plain LaTeX string, and `cases` round-trips through the single
 * `renderLatex` KaTeX path unchanged.
 */

/** Minimum number of equation rows in a system (initial state = 2). */
export const SYSTEM_MIN_ROWS = 2;

/**
 * Build the final LaTeX for a system from independent row expressions.
 * Rows are joined with the `cases` row separator `\\`. Row content is
 * kept verbatim — it is already LaTeX (fractions, powers, negatives,
 * parentheses all pass through untouched).
 */
export function buildSystemLatex(rows: string[]): string {
  const body = rows.map((row) => row.trim()).join(' \\\\\n');
  return `\\begin{cases}\n${body}\n\\end{cases}`;
}

const SYSTEM_WHOLE_RE = /^\s*\\begin\{cases\}([\s\S]*?)\\end\{cases\}\s*$/;

/**
 * Parse a LaTeX string back into system rows. Returns `null` when the
 * whole string is not exactly one `cases` environment — embedded systems
 * inside a larger expression are intentionally NOT parsed (the constructor
 * only edits a system that IS the entire content).
 *
 * Interior empty rows are preserved; a single trailing empty fragment
 * produced by a trailing `\\` separator is dropped.
 */
export function parseSystemLatex(latex: string): string[] | null {
  const match = SYSTEM_WHOLE_RE.exec(latex);
  if (!match) return null;
  const body = match[1];
  const rows = body.split('\\\\').map((row) => row.trim());
  while (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  return rows;
}

/** True when the entire LaTeX string is a `cases` system. */
export function isSystemLatex(latex: string): boolean {
  return parseSystemLatex(latex) !== null;
}

/** Append a new empty equation row. */
export function addSystemRow(rows: string[]): string[] {
  return [...rows, ''];
}

/**
 * Remove a row. Returns the original array unchanged when removal would
 * violate the minimum row count or the index is out of range.
 */
export function removeSystemRow(rows: string[], index: number): string[] {
  if (index < 0 || index >= rows.length || rows.length <= SYSTEM_MIN_ROWS) return rows;
  return rows.filter((_, i) => i !== index);
}

/** Move a row up (-1) or down (+1). Out-of-range moves are no-ops. */
export function moveSystemRow(rows: string[], index: number, dir: -1 | 1): string[] {
  const target = index + dir;
  if (index < 0 || index >= rows.length || target < 0 || target >= rows.length) return rows;
  const next = [...rows];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Clear a single row's content (keeps the row). */
export function clearSystemRow(rows: string[], index: number): string[] {
  if (index < 0 || index >= rows.length) return rows;
  return rows.map((row, i) => (i === index ? '' : row));
}

/**
 * Explanation sections parsing and manipulation.
 * Handles per-example explanation sections inside the single `explanation` string.
 * Extracted from the monolithic QuestionComposer component.
 */

import type { ContentBlock } from '@/features/content-studio/questions/types/Question';
import type {
  ExplanationSections,
  MathInsightEntry,
  MathExampleTarget,
  ExampleStepsAvailability,
} from '../types';
import { EXAMPLE_SECTION_RE } from '../constants';
/* ── Split / Join ─────────────────────────────────────────────────────── */

/**
 * Splits the raw explanation string into general text and per-example sections.
 *
 * Wire format (superset of what `buildStepsExplanationText` already emits):
 *
 *   <free general text>
 *
 *   Пример 1:
 *   <section body>
 *
 *   Пример 2:
 *   <section body>
 *
 * Rules:
 * - sections are bound POSITIONALLY: section N ↔ N-th math block in canvas
 *   order. Canvas block ids are regenerated on every load
 *   (`deserializeContentBlocks`, `parseQuestionTextToBlocks`), so id-keyed
 *   binding cannot survive a reload — position is the only stable key.
 * - markers for unknown positions (deleted examples, hand-written numbers)
 *   are preserved verbatim on re-serialize: never silently destroyed.
 * - empty bodies are not serialized (no marker litter).
 * - legacy `Формула N:` markers (stored before the rename) are still
 *   recognized on parse and re-emitted as `Пример N:` on the next write
 *   (self-migrating, no DB migration needed).
 */
export function splitExplanationSections(raw: string): ExplanationSections {
  const byExample = new Map<number, string>();
  const generalLines: string[] = [];
  let current: number | null = null;
  let currentLines: string[] = [];

  const flush = (): void => {
    if (current == null) {
      generalLines.push(...currentLines);
    } else if (currentLines.join('\n').trim().length > 0) {
      const prev = byExample.get(current);
      const body = currentLines.join('\n');
      byExample.set(current, prev == null ? body : `${prev}\n${body}`);
    }
    currentLines = [];
  };

  for (const line of raw.split('\n')) {
    const marker = EXAMPLE_SECTION_RE.exec(line.trim());
    if (marker != null) {
      flush();
      current = Number(marker[1]);
      continue;
    }
    currentLines.push(line);
  }
  flush();

  return { general: generalLines.join('\n'), byExample };
}

/**
 * Joins explanation sections back into a single string.
 * Empty bodies are omitted (no marker litter).
 */
export function joinExplanationSections(sections: ExplanationSections): string {
  const parts: string[] = [];
  const general = sections.general.trim();
  if (general.length > 0) parts.push(general);
  const positions = [...sections.byExample.keys()].sort((a, b) => a - b);
  for (const position of positions) {
    const body = (sections.byExample.get(position) ?? '').trim();
    if (body.length === 0) continue;
    parts.push(`Пример ${position}:\n${body}`);
  }
  return parts.join('\n\n');
}

/* ── Section Manipulation ─────────────────────────────────────────────── */

/**
 * Replaces one example section (empty body removes its marker).
 */
export function setExampleSection(raw: string, position: number, body: string): string {
  const sections = splitExplanationSections(raw);
  if (body.trim().length > 0) sections.byExample.set(position, body);
  else sections.byExample.delete(position);
  return joinExplanationSections(sections);
}

/**
 * Replaces the general (unbound) section.
 */
export function setGeneralSection(raw: string, body: string): string {
  const sections = splitExplanationSections(raw);
  sections.general = body;
  return joinExplanationSections(sections);
}

/* ── Canvas Examples ──────────────────────────────────────────────────── */

/**
 * The 1-based example position of a canvas block — the inverse lookup of
 * `buildMathExamples`, for callers that hold a block id and need its section
 * number (the `=`-reset handler). Returns null for a non-math / unknown block,
 * i.e. "no explanation section is bound to it".
 */
export function mathExampleIndexOf(
  contentBlocks: readonly ContentBlock[],
  blockId: string,
): number | null {
  let index = 0;
  for (const block of contentBlocks) {
    if (block.type !== 'math') continue;
    index += 1;
    if (block.id === blockId) return index;
  }
  return null;
}

/**
 * The clearing half of the generated-steps lifecycle.
 *
 * A `Пример N:` body is valid ONLY while the N-th math block can still produce
 * a step sequence. `available` is the caller's verdict for that block, computed
 * with `hasStepsFor(analysis)` — a pure function of the CURRENT formula, so it
 * is correct from the very first render after a reload (unlike the `=`-anchor,
 * which is momentarily false on mount). That is what makes a reopened question
 * with a `=`-less formula drop its stale section instead of restoring it.
 *
 * Sections are whole-container drops, O(1) each and independent of the number
 * of steps, and only the unfounded positions are touched: the general
 * (unbound) section and every other example survive. Returns the input
 * unchanged when there is nothing to clear.
 */
export function clearUnavailableExampleSections(
  raw: string,
  availability: readonly ExampleStepsAvailability[],
): string {
  let result = raw;
  for (const { index, available } of availability) {
    if (available) continue;
    result = setExampleSection(result, index, '');
  }
  return result;
}

/**
 * All math content blocks in canvas order (insights joined where present).
 * Blocks without insights (no `=` yet) still get an accordion — teachers
 * can write manual explanations before generating steps.
 */
export function buildMathExamples(
  contentBlocks: ContentBlock[],
  mathInsights: Record<string, MathInsightEntry>,
): MathExampleTarget[] {
  const result: MathExampleTarget[] = [];
  let index = 0;
  for (const block of contentBlocks) {
    if (block.type !== 'math') continue;
    index += 1;
    const insight = mathInsights[block.id];
    result.push({
      blockId: block.id,
      index,
      latex: block.latex,
      analysis: insight?.analysis ?? null,
      anchored: insight?.anchored ?? false,
    });
  }
  return result;
}
/**
 * Step numbering mode.
 * - AUTO: number is managed by the system (sequential integers)
 * - MANUAL: author can type any custom label (e.g., "1.1", "2а", "шаг A")
 */
export type StepNumberMode = 'AUTO' | 'MANUAL';

/**
 * A single explanation step — UI-only model, never persisted as such.
 * Storage remains a plain string with [STEP ...] markers.
 */
export interface ExplanationStep {
  id: string;              // unique UUID, stable across edits
  order: number;           // sort key (0, 1, 2, …)
  number: string;          // displayed label (e.g., "1", "1.1", "2")
  numberMode: StepNumberMode;
  content: string;         // raw step body (text + $…$ formulas)
}

/**
 * Parsed explanation structure: free text before first step + ordered steps.
 */
export interface ParsedExplanation {
  general: string;         // text before the first [STEP] marker
  steps: ExplanationStep[]; // steps in document order (by `order`)
}

/**
 * Generate a new UUID for a step.
 * Exported for testing (can be mocked via `setNewIdFn`).
 */
let _newIdFn = (): string => globalThis.crypto.randomUUID();

export function newId(): string {
  return _newIdFn();
}

/** Replace the UUID generator (for testing). */
export function setNewIdFn(fn: () => string): () => string {
  const prev = _newIdFn;
  _newIdFn = fn;
  return prev;
}

/**
 * String markers used for serialization.
 * Format: [STEP id="uuid" number="label" mode="AUTO|MANUAL"]
 *         …content…
 *         [/STEP]
 */
const STEP_OPEN_RE = /\[STEP\s+id="([^"]+)"\s+number="([^"]*)"\s+mode="(AUTO|MANUAL)"\]/;
const STEP_CLOSE = '[/STEP]';

/**
 * Parse the single `explanation` string into structured steps.
 * Unknown/legacy formats fall back to: everything → general, no steps.
 */
export function parseExplanationSteps(rawExplanation: string): ParsedExplanation {
  const generalLines: string[] = [];
  const steps: ExplanationStep[] = [];

  let currentStep: ExplanationStep | null = null;
  let currentContentLines: string[] = [];
  let inStep = false;
  let order = 0;

  for (const line of rawExplanation.split('\n')) {
    const openMatch = STEP_OPEN_RE.exec(line.trim());
    const isClose = line.trim() === STEP_CLOSE;

    if (openMatch && !inStep) {
      // Flush any accumulated general text
      if (currentContentLines.length > 0) {
        generalLines.push(...currentContentLines);
        currentContentLines = [];
      }
      // Start new step
      currentStep = {
        id: openMatch[1],
        order: order++,
        number: openMatch[2],
        numberMode: openMatch[3] as StepNumberMode,
        content: '',
      };
      inStep = true;
      continue;
    }

    if (isClose && inStep && currentStep) {
      // End current step
      currentStep.content = currentContentLines.join('\n').trim();
      // Include empty steps so they can be edited
      steps.push(currentStep);
      currentStep = null;
      currentContentLines = [];
      inStep = false;
      continue;
    }

    // Content line
    currentContentLines.push(line);
  }

  // Flush trailing content after last step (or all content if no steps)
  if (currentContentLines.length > 0) {
    if (inStep && currentStep) {
      // Unclosed step — treat as general (graceful degradation)
      generalLines.push(...currentContentLines);
    } else {
      generalLines.push(...currentContentLines);
    }
  }

  return {
    general: generalLines.join('\n').trim(),
    steps,
  };
}

/**
 * Serialize general text + steps back to the single stored string.
 * Empty steps are INCLUDED (so a newly added step appears immediately).
 */
export function serializeExplanationSteps(general: string, steps: ExplanationStep[]): string {
  const parts: string[] = [];

  if (general.trim().length > 0) {
    parts.push(general.trim());
  }

  // Sort by order to guarantee stable output
  const sorted = [...steps].sort((a, b) => a.order - b.order);

  for (const step of sorted) {
    parts.push(`[STEP id="${step.id}" number="${step.number}" mode="${step.numberMode}"]`);
    parts.push(step.content.trim());
    parts.push(STEP_CLOSE);
  }

  return parts.join('\n\n');
}

/**
 * Compute the next AUTO step number.
 * Finds the smallest positive integer not used by any existing AUTO-mode step.
 * Returns string (e.g., "1", "2", "3").
 */
export function getNextStepNumber(steps: ExplanationStep[]): string {
  const used = new Set<number>();
  for (const step of steps) {
    if (step.numberMode === 'AUTO') {
      const n = Number(step.number);
      if (Number.isInteger(n) && n > 0) used.add(n);
    }
  }
  let next = 1;
  while (used.has(next)) next++;
  return String(next);
}

/**
 * Create a new step with the next available AUTO number.
 */
export function createStep(content = '', numberMode: StepNumberMode = 'AUTO', existingSteps: ExplanationStep[] = []): ExplanationStep {
  return {
    id: newId(),
    order: existingSteps.length,
    number: numberMode === 'AUTO' ? getNextStepNumber(existingSteps) : '',
    numberMode,
    content,
  };
}

/**
 * Insert a step at a specific position (by order index).
 * Returns new steps array with orders renumbered.
 */
export function insertStepAt(
  steps: ExplanationStep[],
  atIndex: number,
  step: ExplanationStep,
): ExplanationStep[] {
  const next = [...steps];
  // Shift orders of subsequent steps
  for (const s of next) {
    if (s.order >= atIndex) s.order += 1;
  }
  step.order = atIndex;
  next.splice(atIndex, 0, step);
  return next;
}

/**
 * Remove a step by id. Returns new array with orders compacted.
 */
export function removeStep(steps: ExplanationStep[], stepId: string): ExplanationStep[] {
  const filtered = steps.filter((s) => s.id !== stepId);
  // Re-index orders
  return filtered.map((s, i) => ({ ...s, order: i }));
}

/**
 * Move a step to a new order position.
 */
export function moveStep(steps: ExplanationStep[], stepId: string, newOrder: number): ExplanationStep[] {
  const from = steps.findIndex((s) => s.id === stepId);
  if (from < 0) return steps;
  const next = [...steps];
  const [moved] = next.splice(from, 1);
  if (!moved) return steps;
  const clamped = Math.max(0, Math.min(newOrder, next.length));
  next.splice(clamped, 0, moved);
  // Re-index
  return next.map((s, i) => ({ ...s, order: i }));
}

/**
 * Update step content.
 */
export function updateStepContent(steps: ExplanationStep[], stepId: string, content: string): ExplanationStep[] {
  return steps.map((s) => (s.id === stepId ? { ...s, content } : s));
}

/**
 * Update step number (for MANUAL mode) or switch mode.
 */
export function updateStepNumber(
  steps: ExplanationStep[],
  stepId: string,
  number: string,
  numberMode: StepNumberMode,
): ExplanationStep[] {
  return steps.map((s) =>
    s.id === stepId ? { ...s, number, numberMode } : s,
  );
}

/**
 * Toggle step between AUTO and MANUAL mode.
 * When switching to AUTO, assigns next available number.
 */
export function toggleStepMode(
  steps: ExplanationStep[],
  stepId: string,
): ExplanationStep[] {
  return steps.map((s) => {
    if (s.id !== stepId) return s;
    if (s.numberMode === 'AUTO') {
      return { ...s, numberMode: 'MANUAL' as StepNumberMode };
    }
    return { ...s, numberMode: 'AUTO' as StepNumberMode, number: getNextStepNumber(steps) };
  });
}
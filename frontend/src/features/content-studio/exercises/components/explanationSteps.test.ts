import { describe, it, expect } from 'vitest';

import {
  parseExplanationSteps,
  serializeExplanationSteps,
  getNextStepNumber,
  createStep,
  insertStepAt,
  removeStep,
  moveStep,
  updateStepContent,
  updateStepNumber,
  toggleStepMode,
  setNewIdFn,
  type ExplanationStep,
} from './explanationSteps';

let uuidCounter = 0;
const mockNewId = () => `mock-uuid-${++uuidCounter}`;

beforeEach(() => {
  uuidCounter = 0;
  setNewIdFn(mockNewId);
});

afterAll(() => {
  // Restore default
  setNewIdFn(() => globalThis.crypto.randomUUID());
});

function makeStep(overrides: Partial<ExplanationStep> = {}): ExplanationStep {
  return {
    id: 'test-id',
    order: 0,
    number: '1',
    numberMode: 'AUTO',
    content: '',
    ...overrides,
  };
}

describe('explanationSteps', () => {
  describe('parseExplanationSteps', () => {
    it('returns all text as general when no markers', () => {
      const raw = 'Just some explanation text.\nWith multiple lines.';
      const result = parseExplanationSteps(raw);
      expect(result.general).toBe(raw);
      expect(result.steps).toHaveLength(0);
    });

    it('parses a single AUTO step', () => {
      const raw = `General text before.

[STEP id="uuid-1" number="1" mode="AUTO"]
Step content with $x^2$ formula.
[/STEP]

Text after.`;
      const result = parseExplanationSteps(raw);
      // Text after step goes to general (everything outside steps)
      expect(result.general).toBe('General text before.\n\n\nText after.');
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0]).toMatchObject({
        id: 'uuid-1',
        number: '1',
        numberMode: 'AUTO',
        content: 'Step content with $x^2$ formula.',
      });
    });

    it('parses multiple steps with mixed modes', () => {
      const raw = `Intro.

[STEP id="uuid-1" number="1" mode="AUTO"]
First step.
[/STEP]

Middle text.

[STEP id="uuid-2" number="1.1" mode="MANUAL"]
Manual step.
[/STEP]

[STEP id="uuid-3" number="2" mode="AUTO"]
Second auto step.
[/STEP]

Outro.`;
      const result = parseExplanationSteps(raw);
      expect(result.general).toContain('Intro.');
      expect(result.general).toContain('Outro.');
      expect(result.steps).toHaveLength(3);
      expect(result.steps[0].numberMode).toBe('AUTO');
      expect(result.steps[1].numberMode).toBe('MANUAL');
      expect(result.steps[2].numberMode).toBe('AUTO');
    });

    it('handles unclosed step gracefully (treats as general)', () => {
      const raw = `Before.

[STEP id="uuid-1" number="1" mode="AUTO"]
Unclosed step content
No closing tag.`;
      const result = parseExplanationSteps(raw);
      expect(result.general).toContain('Before.');
      expect(result.general).toContain('Unclosed step content');
      expect(result.steps).toHaveLength(0);
    });

    it('parses empty steps', () => {
      const raw = `[STEP id="uuid-1" number="1" mode="AUTO"]
[/STEP]`;
      const result = parseExplanationSteps(raw);
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].id).toBe('uuid-1');
      expect(result.steps[0].content).toBe('');
    });

    it('preserves order from markers', () => {
      const raw = `[STEP id="uuid-3" number="3" mode="AUTO"]
Third
[/STEP]

[STEP id="uuid-1" number="1" mode="AUTO"]
First
[/STEP]`;
      const result = parseExplanationSteps(raw);
      expect(result.steps[0].id).toBe('uuid-3');
      expect(result.steps[1].id).toBe('uuid-1');
      expect(result.steps[0].order).toBe(0);
      expect(result.steps[1].order).toBe(1);
    });
  });

  describe('serializeExplanationSteps', () => {
    it('serializes general only', () => {
      const result = serializeExplanationSteps('Just general text.', []);
      expect(result).toBe('Just general text.');
    });

    it('serializes general + steps', () => {
      const steps: ExplanationStep[] = [
        { id: 'uuid-1', order: 0, number: '1', numberMode: 'AUTO', content: 'First step' },
        { id: 'uuid-2', order: 1, number: '2', numberMode: 'AUTO', content: 'Second step' },
      ];
      const result = serializeExplanationSteps('Intro.', steps);
      expect(result).toContain('Intro.');
      expect(result).toContain('[STEP id="uuid-1" number="1" mode="AUTO"]');
      expect(result).toContain('First step');
      expect(result).toContain('[/STEP]');
      expect(result).toContain('[STEP id="uuid-2" number="2" mode="AUTO"]');
    });

    it('includes empty steps', () => {
      const steps: ExplanationStep[] = [
        { id: 'uuid-1', order: 0, number: '1', numberMode: 'AUTO', content: 'Real step' },
        { id: 'uuid-2', order: 1, number: '2', numberMode: 'AUTO', content: '   ' },
      ];
      const result = serializeExplanationSteps('', steps);
      expect(result).toContain('Real step');
      expect(result).toContain('uuid-2');
      expect(result).toContain('[STEP id="uuid-2" number="2" mode="AUTO"]');
      expect(result).toContain('[/STEP]');
    });

    it('sorts by order before serializing', () => {
      const steps: ExplanationStep[] = [
        { id: 'uuid-2', order: 1, number: '2', numberMode: 'AUTO', content: 'Second' },
        { id: 'uuid-1', order: 0, number: '1', numberMode: 'AUTO', content: 'First' },
      ];
      const result = serializeExplanationSteps('', steps);
      const firstIdx = result.indexOf('First');
      const secondIdx = result.indexOf('Second');
      expect(firstIdx).toBeLessThan(secondIdx);
    });
  });

  describe('round-trip', () => {
    it('parse → serialize → parse preserves structure', () => {
      const original = `General explanation.

[STEP id="uuid-1" number="1" mode="AUTO"]
Step one with $x=1$
[/STEP]

Middle.

[STEP id="uuid-2" number="1.5" mode="MANUAL"]
Manual step.
[/STEP]

[STEP id="uuid-3" number="2" mode="AUTO"]
Step two.
[/STEP]

Final.`;

      const parsed = parseExplanationSteps(original);
      const serialized = serializeExplanationSteps(parsed.general, parsed.steps);
      const reparsed = parseExplanationSteps(serialized);

      expect(reparsed.general.trim()).toBe(parsed.general.trim());
      expect(reparsed.steps).toHaveLength(parsed.steps.length);
      for (let i = 0; i < parsed.steps.length; i++) {
        expect(reparsed.steps[i].id).toBe(parsed.steps[i].id);
        expect(reparsed.steps[i].number).toBe(parsed.steps[i].number);
        expect(reparsed.steps[i].numberMode).toBe(parsed.steps[i].numberMode);
        expect(reparsed.steps[i].content.trim()).toBe(parsed.steps[i].content.trim());
      }
    });
  });

  describe('getNextStepNumber', () => {
    it('returns "1" for empty steps', () => {
      expect(getNextStepNumber([])).toBe('1');
    });

    it('returns next unused positive integer', () => {
      const steps: ExplanationStep[] = [
        makeStep({ number: '1', numberMode: 'AUTO' }),
        makeStep({ number: '2', numberMode: 'AUTO' }),
      ];
      expect(getNextStepNumber(steps)).toBe('3');
    });

    it('ignores MANUAL steps', () => {
      const steps: ExplanationStep[] = [
        makeStep({ number: '1', numberMode: 'AUTO' }),
        makeStep({ number: '5', numberMode: 'MANUAL' }),
      ];
      expect(getNextStepNumber(steps)).toBe('2');
    });

    it('ignores non-integer AUTO numbers', () => {
      const steps: ExplanationStep[] = [
        makeStep({ number: '1.5', numberMode: 'AUTO' }), // not integer
        makeStep({ number: '2', numberMode: 'AUTO' }),
      ];
      expect(getNextStepNumber(steps)).toBe('1');
    });

    it('ignores non-positive numbers', () => {
      const steps: ExplanationStep[] = [
        makeStep({ number: '0', numberMode: 'AUTO' }),
        makeStep({ number: '-1', numberMode: 'AUTO' }),
        makeStep({ number: '1', numberMode: 'AUTO' }),
      ];
      expect(getNextStepNumber(steps)).toBe('2');
    });

    it('finds gaps', () => {
      const steps: ExplanationStep[] = [
        makeStep({ number: '1', numberMode: 'AUTO' }),
        makeStep({ number: '3', numberMode: 'AUTO' }),
      ];
      expect(getNextStepNumber(steps)).toBe('2');
    });
  });

  describe('createStep', () => {
    it('creates AUTO step with next number', () => {
      const existing: ExplanationStep[] = [
        makeStep({ number: '1', numberMode: 'AUTO' }),
      ];
      const step = createStep('content', 'AUTO', existing);
      expect(step.numberMode).toBe('AUTO');
      expect(step.number).toBe('2');
      expect(step.content).toBe('content');
      expect(step.id).toBeDefined();
    });

    it('creates MANUAL step with empty number', () => {
      const step = createStep('content', 'MANUAL', []);
      expect(step.numberMode).toBe('MANUAL');
      expect(step.number).toBe('');
    });
  });

  describe('insertStepAt', () => {
    it('inserts at beginning', () => {
      const steps = [makeStep({ order: 0 }), makeStep({ order: 1 })];
      const newStep = makeStep({ id: 'new', order: 0 });
      const result = insertStepAt(steps, 0, newStep);
      expect(result[0].id).toBe('new');
      expect(result[0].order).toBe(0);
      expect(result[1].order).toBe(1);
      expect(result[2].order).toBe(2);
    });

    it('inserts in middle', () => {
      const steps = [makeStep({ order: 0 }), makeStep({ order: 1 })];
      const newStep = makeStep({ id: 'new', order: 0 });
      const result = insertStepAt(steps, 1, newStep);
      expect(result[0].id).toBe(steps[0].id);
      expect(result[1].id).toBe('new');
      expect(result[2].id).toBe(steps[1].id);
    });
  });

  describe('removeStep', () => {
    it('removes step and reindexes orders', () => {
      const steps = [
        makeStep({ id: 'a', order: 0 }),
        makeStep({ id: 'b', order: 1 }),
        makeStep({ id: 'c', order: 2 }),
      ];
      const result = removeStep(steps, 'b');
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('a');
      expect(result[1].id).toBe('c');
      expect(result[0].order).toBe(0);
      expect(result[1].order).toBe(1);
    });

    it('no-ops on unknown id', () => {
      const steps = [makeStep({ id: 'a', order: 0 })];
      const result = removeStep(steps, 'unknown');
      expect(result).toHaveLength(1);
    });
  });

  describe('moveStep', () => {
    it('moves step to new position', () => {
      const steps = [
        makeStep({ id: 'a', order: 0 }),
        makeStep({ id: 'b', order: 1 }),
        makeStep({ id: 'c', order: 2 }),
      ];
      const result = moveStep(steps, 'a', 2);
      expect(result[0].id).toBe('b');
      expect(result[1].id).toBe('c');
      expect(result[2].id).toBe('a');
      expect(result.map((s) => s.order)).toEqual([0, 1, 2]);
    });

    it('clamps to valid range', () => {
      const steps = [
        makeStep({ id: 'a', order: 0 }),
        makeStep({ id: 'b', order: 1 }),
      ];
      const result = moveStep(steps, 'a', 5);
      expect(result[1].id).toBe('a');
    });
  });

  describe('updateStepContent', () => {
    it('updates content of matching step', () => {
      const steps = [makeStep({ id: 'a', content: 'old' })];
      const result = updateStepContent(steps, 'a', 'new');
      expect(result[0].content).toBe('new');
    });
  });

  describe('updateStepNumber', () => {
    it('updates number and mode', () => {
      const steps = [makeStep({ id: 'a', number: '1', numberMode: 'AUTO' })];
      const result = updateStepNumber(steps, 'a', '1.5', 'MANUAL');
      expect(result[0].number).toBe('1.5');
      expect(result[0].numberMode).toBe('MANUAL');
    });
  });

  describe('toggleStepMode', () => {
    it('AUTO → MANUAL keeps number', () => {
      const steps = [makeStep({ id: 'a', number: '3', numberMode: 'AUTO' })];
      const result = toggleStepMode(steps, 'a');
      expect(result[0].numberMode).toBe('MANUAL');
      expect(result[0].number).toBe('3');
    });

    it('MANUAL → AUTO assigns next available number', () => {
      const steps = [
        makeStep({ id: 'a', number: '1', numberMode: 'AUTO' }),
        makeStep({ id: 'b', number: 'custom', numberMode: 'MANUAL' }),
      ];
      const result = toggleStepMode(steps, 'b');
      expect(result[1].numberMode).toBe('AUTO');
      expect(result[1].number).toBe('2'); // next free integer
    });
  });
});
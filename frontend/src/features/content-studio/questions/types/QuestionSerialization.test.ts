import { describe, it, expect } from 'vitest';
import type {
  ContentBlock,
  AnswerPlaceholderContentBlock,
  PlaceholderSettings,
  InputQuestionContent,
  InputDefinition,
} from './Question';
import {
  serializeContentBlocks,
  deserializeContentBlocks,
  extractPlaceholderSettingsFromInputs,
} from './Question';

/**
 * FILL_GAPS serialization round-trip tests.
 *
 * Verifies that FILL_GAPS authoring state survives the full
 * serialize → backend → deserialize cycle without data loss.
 */

/* ── Helpers ── */

function makePlaceholder(id: string, expectedType: AnswerPlaceholderContentBlock['expectedType']): ContentBlock {
  return { type: 'answer_placeholder', id, expectedType } as ContentBlock;
}

function makeTextBlock(value: string): ContentBlock {
  return { type: 'text', id: crypto.randomUUID(), value };
}

function defaultSettings(): PlaceholderSettings {
  return { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true };
}

/* ═══════════════════════════════════════════════════════════════════════════
   A. FILL_GAPS + TEXT
   ═══════════════════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════════════════
   YOUTUBE question block serialization (linear flow, no position/isPlaying)
   ═══════════════════════════════════════════════════════════════════════════ */

describe('YOUTUBE question content serialization', () => {
  const youtubeData = {
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    videoId: 'dQw4w9WgXcQ',
    title: 'Учебное видео',
    startTime: 42,
    aspectRatio: '16:9' as const,
    controls: false,
    allowFullscreen: true,
  };
  const youtubeBlock: ContentBlock = {
    type: 'YOUTUBE',
    id: 'yt-block-1',
    data: youtubeData,
  };

  it('serializes YOUTUBE as data element without id/position and keeps TEXT/INPUT order', () => {
    const result = serializeContentBlocks([
      makeTextBlock('Посмотрите: '),
      youtubeBlock,
      makePlaceholder('input_1', 'TEXT'),
      makeTextBlock('.'),
    ]);

    expect(result.content[0]).toEqual({ type: 'TEXT', value: 'Посмотрите: ' });
    expect(result.content[1]).toEqual({ type: 'YOUTUBE', data: youtubeData });
    expect(result.content[1]).not.toHaveProperty('position');
    expect(result.content[1]).not.toHaveProperty('id');
    expect(result.content[2]).toEqual({ type: 'INPUT', id: 'input_1' });
    expect(result.content[3]).toEqual({ type: 'TEXT', value: '.' });
  });

  it('deserializes YOUTUBE and ignores runtime isPlaying/position', () => {
    const content = {
      content: [
        {
          type: 'YOUTUBE',
          position: { x: 10, y: 20 },
          data: { ...youtubeData, isPlaying: true, position: { x: 1, y: 2 } },
        },
      ],
      inputs: [],
    } as unknown as InputQuestionContent;

    const restored = deserializeContentBlocks(content);
    expect(restored).toHaveLength(1);
    const block = restored[0] as { type: string; id: string; data: Record<string, unknown> };
    expect(block.type).toBe('YOUTUBE');
    expect(block.id).toBeTruthy();
    expect(block.data).toEqual(youtubeData);
    expect(block.data).not.toHaveProperty('isPlaying');
    expect(block.data).not.toHaveProperty('position');
  });

  it('falls back to videoId for missing title and rejects malformed youtube data on load', () => {
    const restored = deserializeContentBlocks({
      content: [
        {
          type: 'YOUTUBE',
          data: {
            url: 'https://youtu.be/dQw4w9WgXcQ',
            videoId: 'dQw4w9WgXcQ',
            aspectRatio: '16:9',
          },
        },
        { type: 'YOUTUBE', data: { url: '', videoId: '' } },
      ],
      inputs: [],
    } as unknown as InputQuestionContent);

    expect(restored).toHaveLength(1);
    expect((restored[0] as { data: { title: string } }).data.title).toBe('dQw4w9WgXcQ');
  });
});

describe('FILL_GAPS + TEXT serialization', () => {
  it('serializes content block as INPUT with inputType TEXT', () => {
    const blocks: ContentBlock[] = [makeTextBlock('Answer: '), makePlaceholder('gap_1', 'TEXT')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { gap_1: ['Москва'] },
      placeholderSettings: { gap_1: { ...defaultSettings(), caseSensitive: true } },
    });

    expect(result.content[0]).toEqual({ type: 'TEXT', value: 'Answer: ' });
    expect(result.content[1]).toEqual({ type: 'INPUT', id: 'gap_1' });
    expect(result.inputs).toHaveLength(1);
    expect(result.inputs[0].id).toBe('gap_1');
    expect(result.inputs[0].inputType).toBe('TEXT');
    expect(result.inputs[0].correctAnswers).toEqual(['Москва']);
    expect(result.inputs[0].caseSensitive).toBe(true);
  });

  it('preserves placeholder id', () => {
    const blocks: ContentBlock[] = [makePlaceholder('my_custom_gap', 'TEXT')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { my_custom_gap: ['test'] },
    });
    expect(result.content[0]).toEqual({ type: 'INPUT', id: 'my_custom_gap' });
    expect(result.inputs[0].id).toBe('my_custom_gap');
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   B. FILL_GAPS + NUMBER
   ═══════════════════════════════════════════════════════════════════════════ */

describe('FILL_GAPS + NUMBER serialization', () => {
  it('serializes with inputType NUMBER and preserves correctAnswers', () => {
    const blocks: ContentBlock[] = [makePlaceholder('num_1', 'NUMBER')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { num_1: ['-2.5', '2.5'] },
    });

    expect(result.inputs[0].inputType).toBe('NUMBER');
    expect(result.inputs[0].correctAnswers).toEqual(['-2.5', '2.5']);
    expect(result.inputs[0].id).toBe('num_1');
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   C. FILL_GAPS + DECIMAL
   ═══════════════════════════════════════════════════════════════════════════ */

describe('FILL_GAPS + DECIMAL serialization', () => {
  it('serializes with inputType DECIMAL and preserves correctAnswers', () => {
    const blocks: ContentBlock[] = [makePlaceholder('dec_1', 'DECIMAL')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { dec_1: ['3.14'] },
    });

    expect(result.inputs[0].inputType).toBe('DECIMAL');
    expect(result.inputs[0].correctAnswers).toEqual(['3.14']);
    expect(result.inputs[0].id).toBe('dec_1');
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   D. Multiple placeholders
   ═══════════════════════════════════════════════════════════════════════════ */

describe('Multiple placeholders with different types', () => {
  it('each placeholder remains associated with its own definition', () => {
    const blocks: ContentBlock[] = [
      makeTextBlock('gap-1: '),
      makePlaceholder('gap-1', 'NUMBER'),
      makeTextBlock(' gap-2: '),
      makePlaceholder('gap-2', 'TEXT'),
      makeTextBlock(' gap-3: '),
      makePlaceholder('gap-3', 'DECIMAL'),
    ];

    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: {
        'gap-1': ['-2.5'],
        'gap-2': ['Москва', 'москва'],
        'gap-3': ['3.14'],
      },
      placeholderSettings: {
        'gap-1': { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
        'gap-2': { caseSensitive: true, trimWhitespace: false, normalizeWhitespace: true, normalizeYo: false },
        'gap-3': { caseSensitive: false, trimWhitespace: false, normalizeWhitespace: false, normalizeYo: false },
      },
    });

    expect(result.content).toHaveLength(6);
    expect(result.inputs).toHaveLength(3);

    const gap1 = result.inputs.find((i) => i.id === 'gap-1')!;
    const gap2 = result.inputs.find((i) => i.id === 'gap-2')!;
    const gap3 = result.inputs.find((i) => i.id === 'gap-3')!;

    expect(gap1.inputType).toBe('NUMBER');
    expect(gap1.correctAnswers).toEqual(['-2.5']);
    expect(gap1.caseSensitive).toBe(false);
    expect(gap1.trimWhitespace).toBe(true);

    expect(gap2.inputType).toBe('TEXT');
    expect(gap2.correctAnswers).toEqual(['Москва', 'москва']);
    expect(gap2.caseSensitive).toBe(true);
    expect(gap2.trimWhitespace).toBe(false);

    expect(gap3.inputType).toBe('DECIMAL');
    expect(gap3.correctAnswers).toEqual(['3.14']);
    expect(gap3.caseSensitive).toBe(false);
    expect(gap3.trimWhitespace).toBe(false);
    expect(gap3.normalizeWhitespace).toBe(false);
    expect(gap3.normalizeYo).toBe(false);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   E. All four settings
   ═══════════════════════════════════════════════════════════════════════════ */

describe('Per-placeholder settings serialization', () => {
  it('preserves explicit false values for all settings', () => {
    const blocks: ContentBlock[] = [makePlaceholder('ph_1', 'TEXT')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { ph_1: ['a'] },
      placeholderSettings: {
        ph_1: { caseSensitive: false, trimWhitespace: false, normalizeWhitespace: false, normalizeYo: false },
      },
    });

    const def = result.inputs[0];
    expect(def.caseSensitive).toBe(false);
    expect(def.trimWhitespace).toBe(false);
    expect(def.normalizeWhitespace).toBe(false);
    expect(def.normalizeYo).toBe(false);
  });

  it('preserves explicit true values for all settings', () => {
    const blocks: ContentBlock[] = [makePlaceholder('ph_1', 'TEXT')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { ph_1: ['a'] },
      placeholderSettings: {
        ph_1: { caseSensitive: true, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
      },
    });

    const def = result.inputs[0];
    expect(def.caseSensitive).toBe(true);
    expect(def.trimWhitespace).toBe(true);
    expect(def.normalizeWhitespace).toBe(true);
    expect(def.normalizeYo).toBe(true);
  });

  it('omits normalization fields when placeholderSettings is absent (INPUT path)', () => {
    const blocks: ContentBlock[] = [makePlaceholder('ph_1', 'TEXT')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { ph_1: ['a'] },
      // no placeholderSettings → INPUT path
    });

    const def = result.inputs[0];
    expect(def.trimWhitespace).toBeUndefined();
    expect(def.normalizeWhitespace).toBeUndefined();
    expect(def.normalizeYo).toBeUndefined();
    expect(def.caseSensitive).toBe(false);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   F. Full serialize → deserialize round-trip
   ═══════════════════════════════════════════════════════════════════════════ */

describe('FILL_GAPS round-trip: serialize → deserialize', () => {
  it('preserves all semantically relevant data', () => {
    const gap1Id = 'gap-number-1';
    const gap2Id = 'gap-text-2';

    const originalBlocks: ContentBlock[] = [
      makeTextBlock('Решите: 2x + 5 = '),
      makePlaceholder(gap1Id, 'NUMBER'),
      makeTextBlock('. Затем заполните '),
      makePlaceholder(gap2Id, 'TEXT'),
      makeTextBlock('.'),
    ];

    const originalAnswers: Record<string, string[]> = {
      [gap1Id]: ['-2.5'],
      [gap2Id]: ['Москва', 'москва'],
    };

    const originalSettings: Record<string, PlaceholderSettings> = {
      [gap1Id]: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
      [gap2Id]: { caseSensitive: true, trimWhitespace: false, normalizeWhitespace: true, normalizeYo: false },
    };

    // Serialize
    const serialized: InputQuestionContent = serializeContentBlocks(originalBlocks, {
      correctAnswersByPlaceholder: originalAnswers,
      placeholderSettings: originalSettings,
    });

    // Verify serialized structure
    expect(serialized.content).toHaveLength(5);
    expect(serialized.inputs).toHaveLength(2);

    // Deserialize
    const restoredBlocks = deserializeContentBlocks(serialized);
    const restoredSettings = extractPlaceholderSettingsFromInputs(serialized.inputs);

    // Verify block count
    expect(restoredBlocks).toHaveLength(5);

    // Verify TEXT blocks
    const textBlocks = restoredBlocks.filter((b) => b.type === 'text');
    expect(textBlocks).toHaveLength(3);
    expect(textBlocks[0].type === 'text' && textBlocks[0].value).toBe('Решите: 2x + 5 = ');
    expect(textBlocks[1].type === 'text' && textBlocks[1].value).toBe('. Затем заполните ');
    expect(textBlocks[2].type === 'text' && textBlocks[2].value).toBe('.');

    // Verify placeholder blocks
    const placeholders = restoredBlocks.filter((b) => b.type === 'answer_placeholder') as Array<{ type: 'answer_placeholder'; id: string; expectedType: string }>;
    expect(placeholders).toHaveLength(2);

    const restoredGap1 = placeholders.find((p) => p.id === gap1Id)!;
    const restoredGap2 = placeholders.find((p) => p.id === gap2Id)!;

    expect(restoredGap1.expectedType).toBe('NUMBER');
    expect(restoredGap2.expectedType).toBe('TEXT');

    // Verify IDs are stable (INPUT blocks keep original IDs)
    expect(restoredGap1.id).toBe(gap1Id);
    expect(restoredGap2.id).toBe(gap2Id);

    // Verify settings round-trip
    expect(restoredSettings[gap1Id]).toEqual(originalSettings[gap1Id]);
    expect(restoredSettings[gap2Id]).toEqual(originalSettings[gap2Id]);
  });

  it('preserves multiple correct answers through round-trip', () => {
    const blocks: ContentBlock[] = [makePlaceholder('ph_multi', 'TEXT')];
    const answers = ['Москва', 'москва', 'МОСКВА'];

    const serialized = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { ph_multi: answers },
      placeholderSettings: { ph_multi: { caseSensitive: true, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true } },
    });

    const restored = extractPlaceholderSettingsFromInputs(serialized.inputs);
    expect(restored.ph_multi.caseSensitive).toBe(true);
    expect(serialized.inputs[0].correctAnswers).toEqual(answers);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   G. INPUT regression
   ═══════════════════════════════════════════════════════════════════════════ */

describe('INPUT regression guard', () => {
  it('INPUT serialization does NOT include normalization fields', () => {
    const blocks: ContentBlock[] = [makeTextBlock('10 + '), makePlaceholder('input_1', 'NUMBER')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { input_1: ['2'] },
      // no placeholderSettings → INPUT path
    });

    const def = result.inputs[0];
    expect(def.inputType).toBe('NUMBER');
    expect(def.correctAnswers).toEqual(['2']);
    expect(def.caseSensitive).toBe(false);
    // Normalization fields must NOT be present
    expect(def.trimWhitespace).toBeUndefined();
    expect(def.normalizeWhitespace).toBeUndefined();
    expect(def.normalizeYo).toBeUndefined();
  });

  it('INPUT still supports EXPRESSION expectedType in block (legacy)', () => {
    const blocks: ContentBlock[] = [makePlaceholder('expr_1', 'EXPRESSION')];
    const result = serializeContentBlocks(blocks, {
      correctAnswersByPlaceholder: { expr_1: ['x^2'] },
    });

    // EXPRESSION expectedType maps to TEXT inputType in serialization
    expect(result.inputs[0].inputType).toBe('TEXT');
    expect(result.inputs[0].correctAnswers).toEqual(['x^2']);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   H. Legacy null/undefined compatibility
   ═══════════════════════════════════════════════════════════════════════════ */

describe('Legacy null/undefined compatibility', () => {
  it('extractPlaceholderSettingsFromInputs applies defaults for null normalization fields', () => {
    const inputs: InputDefinition[] = [
      {
        id: 'legacy_1',
        inputType: 'TEXT',
        correctAnswers: ['test'],
        caseSensitive: false,
        trimWhitespace: null as unknown as boolean,
        normalizeWhitespace: null as unknown as boolean,
        normalizeYo: null as unknown as boolean,
      },
    ];

    const settings = extractPlaceholderSettingsFromInputs(inputs);
    expect(settings.legacy_1.caseSensitive).toBe(false);
    expect(settings.legacy_1.trimWhitespace).toBe(true);
    expect(settings.legacy_1.normalizeWhitespace).toBe(true);
    expect(settings.legacy_1.normalizeYo).toBe(true);
  });

  it('extractPlaceholderSettingsFromInputs handles missing fields gracefully', () => {
    const inputs: InputDefinition[] = [
      {
        id: 'minimal',
        inputType: 'NUMBER',
        correctAnswers: ['42'],
        caseSensitive: false,
        // no trimWhitespace, normalizeWhitespace, normalizeYo
      } as InputDefinition,
    ];

    const settings = extractPlaceholderSettingsFromInputs(inputs);
    expect(settings.minimal.caseSensitive).toBe(false);
    expect(settings.minimal.trimWhitespace).toBe(true);
    expect(settings.minimal.normalizeWhitespace).toBe(true);
    expect(settings.minimal.normalizeYo).toBe(true);
  });

  it('deserialization of content with missing normalization fields produces stable blocks', () => {
    const content: InputQuestionContent = {
      content: [
        { type: 'TEXT', value: 'Answer: ' },
        { type: 'INPUT', id: 'gap_1' },
      ],
      inputs: [
        { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['ok'], caseSensitive: false },
      ],
    };

    const blocks = deserializeContentBlocks(content);
    const placeholder = blocks.find((b) => b.type === 'answer_placeholder') as { id: string; expectedType: string } | undefined;

    expect(placeholder).toBeDefined();
    expect(placeholder!.id).toBe('gap_1');
    expect(placeholder!.expectedType).toBe('TEXT');

    const settings = extractPlaceholderSettingsFromInputs(content.inputs);
    expect(settings.gap_1.trimWhitespace).toBe(true);
    expect(settings.gap_1.normalizeWhitespace).toBe(true);
    expect(settings.gap_1.normalizeYo).toBe(true);
  });
});

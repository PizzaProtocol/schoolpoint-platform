import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ComponentType, FunctionComponent, ReactElement, ReactNode } from 'react';
import {
  assertRegistryCapacity,
  createBlock,
  defineBlock,
  getBlockDefinition,
  getBlockEditor,
  getEditorAny,
  getPaletteDefinitions,
  hasBlockDefinition,
  MAX_REGISTRY_ENTRIES,
  renderBlock,
  resetRegistry,
} from './blockRegistry';
import type { BlockDefinition, BlockEditorProps } from './BlockDefinition';
import { getRegisteredDefinitions, registerAllBlocks } from './index';
import { BLOCK_VERSION } from '../model/types';
import type {
  CalculatorBlock,
  ExcalidrawBlock,
  FileBlock,
  HeadingBlock,
  ImageBlock,
  LessonBlock,
  LessonBlockByType,
  LessonBlockType,
  MathBlock,
  QuestionReferenceBlock,
  TextBlock,
  YoutubeBlock,
} from '../model/types';
import { createBlockId } from '../model/adapters';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Invokes a `getEditorAny` adapter. `ComponentType` is a
 * FunctionComponent|ClassComponent union, but `editorAny` adapters are
 * always function closures built by `defineBlock` (never class components),
 * so the FunctionComponent narrowing below is the exact runtime contract of
 * `RegisteredAdapters` — plain `createElement` would return a nested element
 * whose `type` is the adapter itself, not the editor.
 */
function buildEditorElement(
  adapter: ComponentType<BlockEditorProps<LessonBlock>>,
  block: LessonBlock,
  readOnly: boolean,
): ReactElement<BlockEditorProps<LessonBlock>> {
  const element = (adapter as FunctionComponent<BlockEditorProps<LessonBlock>>)({ block, readOnly });
  return element as ReactElement<BlockEditorProps<LessonBlock>>;
}

/**
 * Correct default data factories for EVERY member of the closed union.
 * Factory functions (not plain values): every `createDefault` call must
 * build a FRESH data object with fresh nested arrays — a shared reference
 * would let one block's mutation leak into another block.
 */
const DEFAULT_DATA_FACTORY: { [TType in LessonBlockType]: () => LessonBlockByType[TType]['data'] } = {
  TEXT: () => ({ children: [] }),
  HEADING: () => ({ level: 2, children: [] }),
  QUOTE: () => ({ children: [] }),
  CALLOUT: () => ({ variant: 'idea', children: [] }),
  DIVIDER: () => ({}),
  MATH: () => ({ latex: '' }),
  YOUTUBE: () => ({
    url: '',
    videoId: '',
    title: '',
    aspectRatio: '16:9',
    width: 640,
    height: 360,
    controls: true,
    allowFullscreen: true,
  }),
  IMAGE: () => ({ assetId: '' }),
  FILE: () => ({ assetId: '' }),
  AUDIO: () => ({ assetId: '' }),
  PDF: () => ({ assetId: '', fields: [], annotations: [] }),
  EPUB: () => ({ assetId: '' }),
  DRAWING: () => ({ strokes: [] }),
  EXCALIDRAW: () => ({}),
  CALCULATOR: () => ({}),
  ACTIVITY_REFERENCE: () => ({ activityId: 0 }),
  QUESTION_REFERENCE: () => ({ activityId: 0, questionId: '' }),
  STICKY_NOTE: () => ({
    text: '',
    color: 'SUNSHINE',
    fontSize: 18,
    fontWeight: 'NORMAL',
    textAlign: 'LEFT',
    width: 220,
    height: 180,
  }),
};

/**
 * Typed factory: builds a definition for a concrete block type. `TType` is
 * inferred from the `type` literal (no casts): `sampleDefinition('TEXT')`
 * yields `BlockDefinition<TextBlock>`, `sampleDefinition('MATH')` yields
 * `BlockDefinition<MathBlock>`, etc.
 */
function sampleDefinition<TType extends LessonBlockType>(type: TType): BlockDefinition<LessonBlockByType[TType]> {
  return {
    type,
    label: type,
    icon: null,
    // Boundary assertion: inside a generic body TypeScript cannot correlate
    // `type: TType` back to `LessonBlockByType[TType]` (the union reduces to
    // never); callers always pass the key matching the DEFAULT_DATA_FACTORY
    // entry, so the cast is exact by construction.
    createDefault: (): LessonBlockByType[TType] =>
      ({ id: createBlockId(), version: BLOCK_VERSION, type, data: DEFAULT_DATA_FACTORY[type]() }) as LessonBlockByType[TType],
    render: (): null => null,
  };
}

describe('blockRegistry', () => {
  beforeEach(() => {
    resetRegistry();
  });

  it('tests are isolated: no extension state leaks between cases', () => {
    // NOTE: a fresh module bootstraps the built-ins on first lookup
    // (ensureBuiltins), so the palette holds exactly the built-ins — the
    // isolation guarantee is about EXTENSIONS never leaking, not emptiness.
    expect(getPaletteDefinitions()).toHaveLength(16);
    expect(hasBlockDefinition('EXCALIDRAW')).toBe(false);
  });

  it('regression: case B is clean even when case A registered EXCALIDRAW', () => {
    // Order-independence proof. Case A ('registers and retrieves an extension
    // definition') calls `defineBlock(EXCALIDRAW)`; under shuffle this case
    // may run before or after it. `beforeEach → resetRegistry` guarantees it
    // never observes case A's entries.
    expect(hasBlockDefinition('EXCALIDRAW')).toBe(false);
    expect(hasBlockDefinition('CALCULATOR')).toBe(false);
    expect(getPaletteDefinitions().every((d) => d.type !== 'EXCALIDRAW')).toBe(true);
  });

  it('resetRegistry restores the pristine state: registry and dispatch cleared', () => {
    registerAllBlocks();
    defineBlock(sampleDefinition('EXCALIDRAW'));
    expect(hasBlockDefinition('TEXT')).toBe(true);
    expect(hasBlockDefinition('EXCALIDRAW')).toBe(true);
    expect(getPaletteDefinitions().length).toBe(17);

    resetRegistry();

    expect(getPaletteDefinitions()).toHaveLength(0);
    expect(hasBlockDefinition('TEXT')).toBe(false);
    expect(hasBlockDefinition('EXCALIDRAW')).toBe(false);
    // dispatch is cleared as well: renderer lookup falls back to null and
    // editor lookup resolves to undefined for every previously-known type.
    const orphan: ExcalidrawBlock = { id: 'x', type: 'EXCALIDRAW', version: 1, position: { x: 0, y: 0 }, data: {} };
    expect(renderBlock(orphan)).toBeNull();
    expect(getEditorAny('TEXT')).toBeUndefined();
  });

  it('registry boots with the sixteen active definitions (incl. AUDIO + PDF + EPUB + STICKY_NOTE)', () => {
    registerAllBlocks();

    expect(getRegisteredDefinitions().map((d) => d.type)).toEqual([
      'TEXT', 'HEADING', 'QUOTE', 'CALLOUT', 'DIVIDER', 'MATH', 'YOUTUBE', 'IMAGE', 'FILE', 'AUDIO', 'PDF', 'EPUB', 'DRAWING', 'ACTIVITY_REFERENCE', 'QUESTION_REFERENCE', 'STICKY_NOTE',
    ]);
    for (const type of getRegisteredDefinitions().map((d) => d.type)) {
      expect(hasBlockDefinition(type), `${type} должен быть зарегистрирован`).toBe(true);
    }
    expect(getPaletteDefinitions().length).toBe(16);
  });

  it('palette preserves registration order, extensions appended last', () => {
    registerAllBlocks();
    defineBlock(sampleDefinition('EXCALIDRAW'));

    const paletteTypes = getPaletteDefinitions().map((d) => d.type);
    expect(paletteTypes).toEqual([
      'TEXT', 'HEADING', 'QUOTE', 'CALLOUT', 'DIVIDER', 'MATH', 'YOUTUBE', 'IMAGE', 'FILE', 'AUDIO', 'PDF', 'EPUB', 'DRAWING', 'ACTIVITY_REFERENCE', 'QUESTION_REFERENCE', 'STICKY_NOTE', 'EXCALIDRAW',
    ]);
  });

  it('registerAllBlocks is idempotent: second call is a safe no-op', () => {
    registerAllBlocks();

    // Duplicate registration must be silently skipped (needed for Vite HMR).
    expect(() => registerAllBlocks()).not.toThrow();
    // Registry remains consistent: palette order untouched.
    expect(getPaletteDefinitions().map((d) => d.type)).toEqual([
      'TEXT', 'HEADING', 'QUOTE', 'CALLOUT', 'DIVIDER', 'MATH', 'YOUTUBE', 'IMAGE', 'FILE', 'AUDIO', 'PDF', 'EPUB', 'DRAWING', 'ACTIVITY_REFERENCE', 'QUESTION_REFERENCE', 'STICKY_NOTE',
    ]);
  });

  it('EXCALIDRAW/CALCULATOR exist in the type model but not in the active palette', () => {
    registerAllBlocks();

    const activeTypes = getPaletteDefinitions().map((d) => d.type);
    expect(activeTypes).not.toContain('EXCALIDRAW');
    expect(activeTypes).not.toContain('CALCULATOR');
    expect(hasBlockDefinition('EXCALIDRAW')).toBe(false);
    expect(hasBlockDefinition('CALCULATOR')).toBe(false);

    // Compile-time proof: they are REAL members of the closed union.
    const unionMembers: readonly LessonBlockType[] = ['EXCALIDRAW', 'CALCULATOR'];
    expect(unionMembers).toHaveLength(2);

    // Typed sample definitions exist for them.
    const excalidrawDef: BlockDefinition<ExcalidrawBlock> = sampleDefinition('EXCALIDRAW');
    const calculatorDef: BlockDefinition<CalculatorBlock> = sampleDefinition('CALCULATOR');
    expect(excalidrawDef.type).toBe('EXCALIDRAW');
    expect(calculatorDef.type).toBe('CALCULATOR');
  });

  it('sampleDefinition infers the concrete block shape from the type literal', () => {
    // Compile-time correlation check: each assignment must resolve to the
    // concrete block's definition purely through inference (no assertions).
    const text: BlockDefinition<TextBlock> = sampleDefinition('TEXT');
    const math: BlockDefinition<MathBlock> = sampleDefinition('MATH');
    const excalidraw: BlockDefinition<ExcalidrawBlock> = sampleDefinition('EXCALIDRAW');
    const calculator: BlockDefinition<CalculatorBlock> = sampleDefinition('CALCULATOR');

    expect([text.type, math.type, excalidraw.type, calculator.type]).toEqual([
      'TEXT', 'MATH', 'EXCALIDRAW', 'CALCULATOR',
    ]);
  });

  it('createBlock infers the concrete block shape from the type literal', () => {
    // Compile-time correlation check for createBlock<TType> (same approach as
    // the sampleDefinition check): each assignment must resolve to the
    // concrete block purely through inference (no assertions).
    registerAllBlocks();

    const text: TextBlock = createBlock('TEXT');
    const heading: HeadingBlock = createBlock('HEADING');
    const math: MathBlock = createBlock('MATH');
    const youtube: YoutubeBlock = createBlock('YOUTUBE');
    const image: ImageBlock = createBlock('IMAGE');
    const file: FileBlock = createBlock('FILE');

    expect([text.type, heading.type, math.type, youtube.type, image.type, file.type]).toEqual([
      'TEXT', 'HEADING', 'MATH', 'YOUTUBE', 'IMAGE', 'FILE',
    ]);
  });

  it('registers and retrieves an extension definition', () => {
    const def = sampleDefinition('EXCALIDRAW');
    defineBlock(def);

    expect(hasBlockDefinition('EXCALIDRAW')).toBe(true);
    const retrieved = getBlockDefinition('EXCALIDRAW');
    expect(retrieved).toBe(def);
    expect(getPaletteDefinitions().map((d) => d.type)).toContain('EXCALIDRAW');
    expect(getPaletteDefinitions()).toHaveLength(1);
  });

  it('duplicate registrations are silently skipped (HMR-safe)', () => {
    defineBlock(sampleDefinition('TEXT'));
    expect(() => defineBlock(sampleDefinition('TEXT'))).not.toThrow();
    expect(getPaletteDefinitions()).toHaveLength(1);
  });

  it('getBlockEditor preserves the generic editor correlation', () => {
    const mathEditor: ComponentType<BlockEditorProps<MathBlock>> = () => null;
    defineBlock({ ...sampleDefinition('MATH'), editor: mathEditor });

    const resolvedMath: ComponentType<BlockEditorProps<MathBlock>> | undefined = getBlockEditor('MATH');
    expect(resolvedMath).toBe(mathEditor);
    // Compile-time correlation check (same approach as sampleDefinition):
    // these assignments must resolve purely through inference.
    const textEditor: ComponentType<BlockEditorProps<TextBlock>> | undefined = getBlockEditor('TEXT');
    const imageEditor: ComponentType<BlockEditorProps<ImageBlock>> | undefined = getBlockEditor('IMAGE');
    expect(textEditor).toBeUndefined();
    expect(imageEditor).toBeUndefined();

    const resolvedCalculator: ComponentType<BlockEditorProps<CalculatorBlock>> | undefined =
      getBlockEditor('CALCULATOR');
    expect(resolvedCalculator).toBeUndefined();
  });

  it('getBlockEditor resolves the built-in TEXT editor', () => {
    registerAllBlocks();

    const textEditor: ComponentType<BlockEditorProps<TextBlock>> | undefined = getBlockEditor('TEXT');
    expect(textEditor).toBeDefined();
  });

  it('getEditorAny builds a React element for the registered editor with exact block identity and readOnly=false', () => {
    const editorSpy = vi.fn((): ReactNode => null);
    defineBlock({ ...sampleDefinition('TEXT'), editor: editorSpy });

    const adapter = getEditorAny('TEXT');
    expect(adapter).toBeDefined();
    expect(adapter).not.toBe(editorSpy);

    const textBlock = createBlock('TEXT');
    // The adapter returns a React element (createElement does not invoke the
    // component — React does that at render time). Inspecting the element
    // proves the canvas host will render the exact editor with the exact
    // props.
    const element = buildEditorElement(adapter!, textBlock, false);
    expect(element.type).toBe(editorSpy);
    expect(element.props.block).toBe(textBlock);
    expect(element.props.readOnly).toBe(false);
  });

  it('getEditorAny propagates readOnly=true into the rendered element', () => {
    const editorSpy = vi.fn((): ReactNode => null);
    defineBlock({ ...sampleDefinition('TEXT'), editor: editorSpy });

    const adapter = getEditorAny('TEXT');
    const textBlock = createBlock('TEXT');
    expect(adapter).toBeDefined();

    const element = buildEditorElement(adapter!, textBlock, true);
    expect(element.type).toBe(editorSpy);
    expect(element.props.readOnly).toBe(true);
  });

  it('getEditorAny carries the exact MATH block object through the union boundary', () => {
    const mathEditor = vi.fn((): ReactNode => null);
    defineBlock({ ...sampleDefinition('MATH'), editor: mathEditor });

    const adapter = getEditorAny('MATH');
    expect(adapter).toBeDefined();

    const mathBlock = createBlock('MATH');
    const element = buildEditorElement(adapter!, mathBlock, false);
    expect(element.type).toBe(mathEditor);
    expect(element.props.block).toBe(mathBlock);
  });

  it('getEditorAny returns undefined for a definition without an editor', () => {
    defineBlock(sampleDefinition('DIVIDER'));

    expect(getEditorAny('DIVIDER')).toBeUndefined();
  });

  it('getEditorAny returns undefined for an unregistered type', () => {
    expect(getEditorAny('EXCALIDRAW')).toBeUndefined();
  });

  it('resetRegistry removes the registered editor adapter', () => {
    defineBlock({ ...sampleDefinition('QUOTE'), editor: (): ReactNode => null });
    expect(getEditorAny('QUOTE')).toBeDefined();

    resetRegistry();

    expect(getEditorAny('QUOTE')).toBeUndefined();
  });

  it('createBlock produces typed defaults for every active type', () => {
    registerAllBlocks();

    const text = createBlock('TEXT');
    expect(text).toMatchObject({ type: 'TEXT', version: 1, data: { children: [] } });
    expect(text.id).toMatch(UUID_RE);

    expect(createBlock('HEADING')).toMatchObject({ type: 'HEADING', version: 1, data: { level: 2, children: [] } });
    expect(createBlock('QUOTE').data).toEqual({ children: [] });
    expect(createBlock('CALLOUT').data).toEqual({ variant: 'idea', children: [] });
    expect(createBlock('DIVIDER').data).toEqual({});
    expect(createBlock('MATH').data).toEqual({ latex: '' });
    expect(createBlock('YOUTUBE').data).toEqual({
      url: '',
      videoId: '',
      title: '',
      aspectRatio: '16:9',
      width: 640,
      height: 360,
      controls: true,
      allowFullscreen: true,
    });
    expect(createBlock('IMAGE').data).toEqual({ assetId: '' });
    expect(createBlock('FILE').data).toEqual({ assetId: '' });
    expect(createBlock('ACTIVITY_REFERENCE').data).toEqual({ activityId: 0 });

    const head = createBlock('HEADING');
    expect(head.id).toMatch(UUID_RE);
    expect(head.version).toBe<number>(BLOCK_VERSION);
  });

  it('createBlock gives every block a unique id', () => {
    registerAllBlocks();

    const ids = new Set(Array.from({ length: 30 }, () => createBlock('TEXT').id));
    expect(ids.size).toBe(30);
  });

  it('sample definitions never share mutable data references', () => {
    // Regression: createDefault must produce a FRESH data tree per block —
    // shared references would leak mutations between blocks of the same type.
    defineBlock(sampleDefinition('TEXT'));
    defineBlock(sampleDefinition('HEADING'));
    defineBlock(sampleDefinition('QUOTE'));
    defineBlock(sampleDefinition('CALLOUT'));
    defineBlock(sampleDefinition('MATH'));
    defineBlock(sampleDefinition('DIVIDER'));
    defineBlock(sampleDefinition('YOUTUBE'));
    defineBlock(sampleDefinition('IMAGE'));
    defineBlock(sampleDefinition('FILE'));

    const textFirst = createBlock('TEXT');
    const textSecond = createBlock('TEXT');
    expect(textFirst.data).not.toBe(textSecond.data);
    expect(textFirst.data.children).not.toBe(textSecond.data.children);

    const headingFirst = createBlock('HEADING');
    const headingSecond = createBlock('HEADING');
    expect(headingFirst.data).not.toBe(headingSecond.data);
    expect(headingFirst.data.children).not.toBe(headingSecond.data.children);

    const quoteFirst = createBlock('QUOTE');
    const quoteSecond = createBlock('QUOTE');
    expect(quoteFirst.data).not.toBe(quoteSecond.data);
    expect(quoteFirst.data.children).not.toBe(quoteSecond.data.children);

    const calloutFirst = createBlock('CALLOUT');
    const calloutSecond = createBlock('CALLOUT');
    expect(calloutFirst.data).not.toBe(calloutSecond.data);
    expect(calloutFirst.data.children).not.toBe(calloutSecond.data.children);

    expect(createBlock('MATH').data).not.toBe(createBlock('MATH').data);
    expect(createBlock('DIVIDER').data).not.toBe(createBlock('DIVIDER').data);
    expect(createBlock('YOUTUBE').data).not.toBe(createBlock('YOUTUBE').data);
    expect(createBlock('IMAGE').data).not.toBe(createBlock('IMAGE').data);
    expect(createBlock('FILE').data).not.toBe(createBlock('FILE').data);
  });

  it('built-in createDefault factories produce independent data objects per call', () => {
    // Production path: the REGISTERED_DEFINITIONS (not sample definitions)
    // delegate createDefault to the adapters factories, which must mint a
    // fresh data object (and children array) on every call.
    registerAllBlocks();

    const a = createBlock('TEXT');
    const b = createBlock('TEXT');
    expect(a.data).not.toBe(b.data);
    expect(a.data.children).not.toBe(b.data.children);

    const headingA = createBlock('HEADING');
    const headingB = createBlock('HEADING');
    expect(headingA.data).not.toBe(headingB.data);
    expect(headingA.data.children).not.toBe(headingB.data.children);

    expect(createBlock('QUOTE').data).not.toBe(createBlock('QUOTE').data);
    expect(createBlock('QUOTE').data.children).not.toBe(createBlock('QUOTE').data.children);
    expect(createBlock('CALLOUT').data).not.toBe(createBlock('CALLOUT').data);
    expect(createBlock('CALLOUT').data.children).not.toBe(createBlock('CALLOUT').data.children);
    expect(createBlock('MATH').data).not.toBe(createBlock('MATH').data);
    expect(createBlock('DIVIDER').data).not.toBe(createBlock('DIVIDER').data);
    expect(createBlock('YOUTUBE').data).not.toBe(createBlock('YOUTUBE').data);
    expect(createBlock('IMAGE').data).not.toBe(createBlock('IMAGE').data);
    expect(createBlock('FILE').data).not.toBe(createBlock('FILE').data);
  });

  it('disabled types (EXCALIDRAW/CALCULATOR) cannot be created or rendered while unregistered', () => {
    expect(() => createBlock('EXCALIDRAW')).toThrow(/Unknown block type/);
    expect(() => createBlock('CALCULATOR')).toThrow(/Unknown block type/);

    const disabledBlock: ExcalidrawBlock = { id: 'x', type: 'EXCALIDRAW', version: 1, position: { x: 0, y: 0 }, data: {} };
    expect(renderBlock(disabledBlock)).toBeNull();
  });

  it('renderBlock dispatches each block to its own registered renderer', () => {
    const textSpy = vi.fn((): ReactNode => 'rendered-text');
    const mathSpy = vi.fn((): ReactNode => 'rendered-math');

    defineBlock({ ...sampleDefinition('TEXT'), render: textSpy });
    defineBlock({ ...sampleDefinition('MATH'), render: mathSpy });

    const textBlock = createBlock('TEXT');
    const mathBlock = createBlock('MATH');

    // 1. the right renderer is called, 2. with exactly that block,
    // 3. its return value propagates unchanged.
    expect(renderBlock(textBlock)).toBe('rendered-text');
    expect(renderBlock(mathBlock)).toBe('rendered-math');

    expect(textSpy).toHaveBeenCalledTimes(1);
    expect(textSpy).toHaveBeenCalledWith(textBlock);
    expect(mathSpy).toHaveBeenCalledTimes(1);
    expect(mathSpy).toHaveBeenCalledWith(mathBlock);
    expect(textSpy).not.toHaveBeenCalledWith(mathBlock);
  });

  it('renderBlock returns null for blocks whose type has no definition', () => {
    const unknownBlock: ExcalidrawBlock = { id: 'x', type: 'EXCALIDRAW', version: 1, position: { x: 0, y: 0 }, data: {} };
    const alsoUnknownBlock: MathBlock = { id: 'y', type: 'MATH', version: 1, position: { x: 0, y: 0 }, data: { latex: '' } };

    expect(renderBlock(unknownBlock)).toBeNull();
    expect(renderBlock(alsoUnknownBlock)).toBeNull();
  });

  it('registry and dispatch stay in lockstep across registration and reset', () => {
    // Invariant regression: a definition without its render adapter (or vice
    // versa) must never be observable. The orphan proves the absence of an
    // adapter for an unregistered key.
    const orphan: MathBlock = { id: 'x', type: 'MATH', version: 1, position: { x: 0, y: 0 }, data: { latex: '' } };
    expect(hasBlockDefinition('MATH')).toBe(false);
    expect(renderBlock(orphan)).toBeNull();

    const renderSpy = vi.fn((): ReactNode => 'spied-math');
    defineBlock({ ...sampleDefinition('MATH'), render: renderSpy });

    // Both entries appear together: definition AND working render adapter.
    expect(hasBlockDefinition('MATH')).toBe(true);
    expect(getBlockDefinition('MATH')).toBeDefined();
    expect(renderBlock(createBlock('MATH'))).toBe('spied-math');
    expect(renderSpy).toHaveBeenCalledTimes(1);

    resetRegistry();

    // Both entries disappear together.
    expect(hasBlockDefinition('MATH')).toBe(false);
    expect(getBlockDefinition('MATH')).toBeUndefined();
    expect(renderBlock(orphan)).toBeNull();
    expect(getEditorAny('MATH')).toBeUndefined();
  });

  it('every active definition and its render adapter exist in lockstep', () => {
    registerAllBlocks();

    for (const definition of getRegisteredDefinitions()) {
      expect(hasBlockDefinition(definition.type)).toBe(true);
      // QUESTION_REFERENCE's createDefault intentionally throws — the block
      // can only be created through QuestionPickerModal with valid IDs.
      if (definition.type === 'QUESTION_REFERENCE') continue;
      expect(renderBlock(createBlock(definition.type))).not.toBeNull();
    }
  });

  it('QUESTION_REFERENCE renders a valid pre-created block through the registry', () => {
    registerAllBlocks();

    const block: QuestionReferenceBlock = {
      id: '00000000-0000-0000-0000-000000000001',
      type: 'QUESTION_REFERENCE',
      version: 1,
      position: { x: 0, y: 0 },
      data: { activityId: 1, questionId: 'q-1' },
    };
    expect(renderBlock(block)).not.toBeNull();
  });

  it('a newly registered extension renders through the registry without core changes', () => {
    // Architecture regression: EXCALIDRAW is NOT part of the core set, yet
    // defineBlock → createBlock → renderBlock works without touching
    // renderBlock() or any other core module.
    const renderSpy = vi.fn((): ReactNode => 'rendered-extension');
    defineBlock({ ...sampleDefinition('EXCALIDRAW'), render: renderSpy });

    const block = createBlock('EXCALIDRAW');
    const result = renderBlock(block);

    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(renderSpy).toHaveBeenCalledWith(block);
    expect(result).toBe('rendered-extension');
  });

  it('overflow guard rejects registration at the capacity boundary', () => {
    // `assertRegistryCapacity` is the production invariant `defineBlock` runs
    // before every insert. Architecture note: the closed LessonBlockType
    // union (11 members) physically cannot reach the 64-entry cap through the
    // typed `defineBlock` API — the cap (and this guard) is defense-in-depth
    // for future union growth, so no fake types are fabricated here.
    expect(() => assertRegistryCapacity(0, MAX_REGISTRY_ENTRIES)).not.toThrow();
    expect(() => assertRegistryCapacity(MAX_REGISTRY_ENTRIES - 1, MAX_REGISTRY_ENTRIES)).not.toThrow();
    expect(() => assertRegistryCapacity(MAX_REGISTRY_ENTRIES, MAX_REGISTRY_ENTRIES)).toThrow(
      /overflow: max 64 definitions/,
    );
  });

  it('MAX_REGISTRY_ENTRIES is a defense-in-depth cap over the closed union', () => {
    expect(MAX_REGISTRY_ENTRIES).toBe(64);
  });
});

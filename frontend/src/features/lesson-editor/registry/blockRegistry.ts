import { createElement } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { LessonBlock, LessonBlockByType, LessonBlockType } from '../model/types';
import type { BlockDefinition, BlockEditorProps } from './BlockDefinition';

export type { BlockDefinition } from './BlockDefinition';

/**
 * Frontend Block Registry (mirror of the backend BlockRegistry).
 *
 * The registry owns the block-type dispatch. Adding a block type requires
 * declaring a `defineBlock<TType>` call and nothing else: the editor core
 * (canvas, palette, autosave renderer) only reads the registry.
 */

/**
 * Definition-only projection: what every registry entry is, per type.
 */
export type AnyBlockDefinition = {
  [TType in LessonBlockType]: BlockDefinition<LessonBlockByType[TType]>;
}[LessonBlockType];

/**
 * Union-safe dispatch adapters, created at registration time. The adapters
 * close the gap between the heterogeneous `LessonBlock` union and the
 * per-type `BlockDefinition` fields (`render` / `editor`). Internal type —
 * consumers interact with it only through `renderBlock` / `getEditorAny`.
 */
interface RegisteredAdapters {
  /** Union-safe renderer: any `LessonBlock` for this entry's type. */
  renderAny(block: LessonBlock): ReactNode;
  /** Union-safe editing component; absent when the definition has no editor. */
  editorAny?: ComponentType<BlockEditorProps<LessonBlock>>;
}

/**
 * INVARIANT (holds for every entry in both maps, enforced by `defineBlock`):
 *   registry key === dispatch key === definition.type
 * Consequently a lookup by key `type` yields exactly
 * `BlockDefinition<LessonBlockByType[type]>`, and the adapters created at
 * registration may legitimately narrow a `LessonBlock` to that shape.
 *
 * Lockstep guarantee: both maps are written ONLY here. `defineBlock` runs
 * every check first, builds the adapters, and only then inserts both entries
 * back to back — nothing between the two `set` calls can throw (adapter
 * closures are inert until invoked, `createElement` runs only inside them at
 * render time). `resetRegistry` clears both. No other code path can write to
 * either map, so a definition without its adapters (or vice versa) is never
 * observable from outside this module.
 */
const registry = new Map<LessonBlockType, AnyBlockDefinition>();
const dispatch = new Map<LessonBlockType, RegisteredAdapters>();

/**
 * Built-in bootstrap state. All registry state (maps + this flag) lives in
 * this module, so `resetRegistry` restores a deterministic baseline for both
 * production and tests. The registrar is plugged once by `registry/index`
 * (which owns the definition list); until then lookups behave exactly as
 * before (empty maps, no throw).
 */
let builtinRegistrar: (() => void) | null = null;
let builtinsEnsured = false;

/**
 * Called once by `registry/index` at module scope to plug the built-in
 * definitions bootstrap. Stores a function reference only — no call, so no
 * circular-import TDZ risk at evaluation time.
 */
export function setBuiltinRegistrar(registrar: () => void): void {
  builtinRegistrar = registrar;
}

/**
 * Guarantees the built-in definitions are registered. Every public lookup
 * calls this first: a fresh page load that restores an existing document
 * (setDocument, no insertBlockAt yet) must already resolve
 * editors/renderers/palette. Idempotent; deferred to lookup time, never at
 * module evaluation (import-safe despite the registry/definition cycle).
 */
function ensureBuiltins(): void {
  if (builtinsEnsured) return;
  builtinsEnsured = true;
  builtinRegistrar?.();
}

/**
 * Safety cap on registry size. The closed `LessonBlockType` union
 * (a small, fixed set) cannot physically reach this through the typed
 * `defineBlock` API; the cap is defense-in-depth for future union growth and
 * guards against runaway extension registration.
 */
export const MAX_REGISTRY_ENTRIES = 64;

/**
 * Internal overflow guard invoked by `defineBlock` before insertion.
 * Exported only so the boundary contract (size === max refuses, size ===
 * max - 1 allows) is covered by unit tests.
 */
export function assertRegistryCapacity(size: number, max: number): void {
  if (size >= max) {
    throw new Error(`Block registry overflow: max ${max} definitions`);
  }
}

/**
 * TEST ONLY — restores the pristine registry state by dropping every entry
 * from both maps and arming the built-in bootstrap again, so the next lookup
 * deterministically re-registers the built-ins (extension definitions never
 * come back by themselves). Used exclusively by unit tests (see beforeEach in
 * blockRegistry.test.ts) for test isolation; production code must never call
 * it. Not re-exported through any barrel.
 */
export function resetRegistry(): void {
  registry.clear();
  dispatch.clear();
  builtinsEnsured = false;
}

/**
 * Typed lookup used by the type-specific APIs. `Map.get` cannot express the
 * key→value correlation above, so this is the single assertion boundary that
 * the type-specific readers rely on.
 */
function getDefinition<TType extends LessonBlockType>(
  type: TType,
): BlockDefinition<LessonBlockByType[TType]> | undefined {
  ensureBuiltins();
  return registry.get(type) as BlockDefinition<LessonBlockByType[TType]> | undefined;
}

/**
 * Registers a definition under its own `type`. The generic keeps the whole
 * definition (createDefault / render / editor) correlated with the concrete
 * block shape of `TType`; `TType` is inferred from the literal `type`
 * property (or a typed factory result) and the rest of the definition is
 * checked against `LessonBlockByType[TType]`.
 *
 * The caller's definition object is stored unchanged (reference identity is
 * preserved for palette/lookup checks); the runtime-safe adapters live in
 * the dispatch map keyed by the same `definition.type`.
 *
 * Order of guards matters: a duplicate key is reported as
 * "already registered" even at the capacity boundary; the overflow error is
 * reserved for genuinely new keys.
 */
export function defineBlock<TType extends LessonBlockType>(
  definition: BlockDefinition<LessonBlockByType[TType]> & { type: TType },
): BlockDefinition<LessonBlockByType[TType]> {
  if (registry.has(definition.type)) {
    return definition;
  }
  assertRegistryCapacity(registry.size, MAX_REGISTRY_ENTRIES);
  const Editor = definition.editor;
  // Assertion boundary (adapter creation): a block dispatched into these
  // adapters for `definition.type` has block.type === definition.type, so it
  // is exactly LessonBlockByType[TType] at runtime.
  const adapters: RegisteredAdapters = {
    renderAny: (block: LessonBlock): ReactNode => definition.render(block as LessonBlockByType[TType]),
    editorAny:
      Editor == null
        ? undefined
        : (props: BlockEditorProps<LessonBlock>): ReactNode =>
            createElement(Editor, { block: props.block as LessonBlockByType[TType], readOnly: props.readOnly }),
  };
  dispatch.set(definition.type, adapters);
  // Assertion boundary (storage): `definition.type` is `TType` by
  // construction, so the stored union member is the one for `TType`.
  registry.set(definition.type, definition as AnyBlockDefinition);
  return definition;
}

/**
 * Definition lookup keyed by `LessonBlockType` (see `getDefinition` for the
 * type-correlated variant).
 */
export function getBlockDefinition(type: LessonBlockType): AnyBlockDefinition | undefined {
  ensureBuiltins();
  return registry.get(type);
}

export function hasBlockDefinition(type: LessonBlockType): boolean {
  ensureBuiltins();
  return registry.has(type);
}

/**
 * Block factory: the one place that turns a `LessonBlockType` into a fresh
 * block. Every block gets a UUID + `version = 1` from its definition's
 * `createDefault`. Throws for unknown/unregistered types instead of silently
 * producing a crippled block. The return is correlated with the requested
 * key: `createBlock('TEXT') : TextBlock`.
 */
export function createBlock<TType extends LessonBlockType>(type: TType): LessonBlockByType[TType] {
  const definition = getDefinition(type);
  if (definition == null) {
    throw new Error(`Unknown block type: ${type}`);
  }
  return definition.createDefault();
}

/** Ordered definitions for the palette/slash menu (registration order). */
export function getPaletteDefinitions(): readonly AnyBlockDefinition[] {
  ensureBuiltins();
  return [...registry.values()];
}

/**
 * The union-safe editing component for a registered type — what the canvas
 * host renders. Absent when the definition has no editor.
 */
export function getEditorAny(type: LessonBlockType): ComponentType<BlockEditorProps<LessonBlock>> | undefined {
  ensureBuiltins();
  return dispatch.get(type)?.editorAny;
}

export function getBlockEditor<TType extends LessonBlockType>(
  type: TType,
): ComponentType<BlockEditorProps<LessonBlockByType[TType]>> | undefined {
  return getDefinition(type)?.editor;
}

/**
 * Renders a block through its registered definition — registry dispatch only.
 * The adapters were created at registration time, so no switch on `block.type`
 * is needed (or allowed) here: a newly registered type renders immediately.
 */
export function renderBlock(block: LessonBlock): ReactNode | null {
  ensureBuiltins();
  return dispatch.get(block.type)?.renderAny(block) ?? null;
}
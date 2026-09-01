/**
 * @module topicIconRegistry
 *
 * ## Architectural Contract
 *
 * This module is the **Single Source of Truth** for topic icon definitions.
 * It is a **pure domain layer** — zero dependencies on React, MUI, or any
 * UI library. All rendering concerns are delegated to `topicIconComponents.tsx`.
 *
 * ## Append-Only DB Contract
 *
 * `TopicIconKey` is a **closed, versioned, append-only** dictionary.
 * Keys are persisted in `topics.icon_key` (VARCHAR(64) NULL) and referenced
 * via API. Existing keys MUST never be removed or renamed — that is a
 * breaking change requiring a data migration. New keys may only be appended
 * to the end of the union.
 *
 * ## Display Architecture
 *
 * Each icon has exactly one display source:
 *
 * - **`asset`** — a local PNG from Microsoft Fluent Emoji 3D collection
 *   (`public/assets/third-party/fluent-emoji/`, MIT License).
 *
 * - **`vector`** — a semantic key mapping to a UI library icon component
 *   (resolved by the adapter layer, NOT by this module).
 *
 * The discriminated union `TopicIconDisplay` enforces exhaustive handling
 * at the UI layer via `switch (display.kind)`.
 *
 * ## i18n
 *
 * Each definition carries a `labelKey` for i18n lookup and a `fallbackLabel`
 * (Russian) used when the translation is absent.
 */

// ---------------------------------------------------------------------------
// Domain Types
// ---------------------------------------------------------------------------

/**
 * Closed union of all valid topic icon keys.
 *
 * **Append-only**: new keys may be added, existing keys must NEVER be removed
 * or renamed. These values are persisted in `topics.icon_key`.
 */
export type TopicIconKey =
  | 'calculator'
  | 'numbers'
  | 'geometry'
  | 'reading'
  | 'writing'
  | 'science'
  | 'puzzle'
  | 'idea';

/**
 * Semantic vector icon key — pure domain identifiers that map to UI library
 * components in the adapter layer. These names are intentionally abstract
 * (not MUI PascalCase, not file names) so the domain layer has zero coupling
 * to any specific icon library.
 */
export type TopicSemanticVectorKey =
  | 'calculator'
  | 'numbers'
  | 'geometry'
  | 'reading'
  | 'writing'
  | 'science'
  | 'puzzle'
  | 'lightbulb';

// ---------------------------------------------------------------------------
// Display Discriminated Union
// ---------------------------------------------------------------------------

/** Icon rendered as a local 3D PNG asset (Fluent Emoji). */
export interface TopicAssetDisplay {
  readonly kind: 'asset';
  /** Path from public root, e.g. `/assets/third-party/fluent-emoji/…/3d.png`. */
  readonly src: string;
}

/** Icon rendered as a vector component — resolved by the UI adapter layer. */
export interface TopicVectorDisplay {
  readonly kind: 'vector';
  /** Semantic key — see {@link TopicSemanticVectorKey}. */
  readonly semanticKey: TopicSemanticVectorKey;
}

/**
 * Discriminated union for icon display source.
 *
 * The UI layer uses `switch (display.kind)` to choose between an `<img>`
 * (asset) or an `<SvgIcon>` (vector) rendering strategy.
 */
export type TopicIconDisplay = TopicAssetDisplay | TopicVectorDisplay;

// ---------------------------------------------------------------------------
// Definition Interface
// ---------------------------------------------------------------------------

/**
 * Complete immutable definition of a single topic icon.
 * All fields are `readonly` — definitions are treated as value objects.
 */
export interface TopicIconDefinition {
  /** Stable key persisted in the database and API. */
  readonly key: TopicIconKey;
  /** i18n translation key, e.g. `'topic.icon.calculator'`. */
  readonly labelKey: string;
  /**
   * Canonical Russian fallback label used when i18n translation is unavailable.
   */
  readonly fallbackLabel: string;
  /** Display source — either a 3D asset or a vector icon semantic key. */
  readonly display: TopicIconDisplay;
}

// ---------------------------------------------------------------------------
// Registry Data (append-only, immutable)
// ---------------------------------------------------------------------------

/**
 * Curated, immutable registry of all topic icon definitions.
 *
 * - Icons with a Fluent Emoji 3D asset use `kind: 'asset'`.
 * - Icons without a 3D asset use `kind: 'vector'` with a semantic key.
 * - Order is stable — append new entries at the end.
 */
export const TOPIC_ICONS = [
  {
    key: 'calculator',
    labelKey: 'topic.icon.calculator',
    fallbackLabel: 'Математика',
    display: { kind: 'vector', semanticKey: 'calculator' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'numbers',
    labelKey: 'topic.icon.numbers',
    fallbackLabel: 'Числа',
    display: { kind: 'vector', semanticKey: 'numbers' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'geometry',
    labelKey: 'topic.icon.geometry',
    fallbackLabel: 'Геометрия',
    display: { kind: 'vector', semanticKey: 'geometry' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'reading',
    labelKey: 'topic.icon.reading',
    fallbackLabel: 'Чтение',
    display: { kind: 'vector', semanticKey: 'reading' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'writing',
    labelKey: 'topic.icon.writing',
    fallbackLabel: 'Письмо',
    display: { kind: 'vector', semanticKey: 'writing' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'science',
    labelKey: 'topic.icon.science',
    fallbackLabel: 'Наука',
    display: { kind: 'vector', semanticKey: 'science' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'puzzle',
    labelKey: 'topic.icon.puzzle',
    fallbackLabel: 'Задачи',
    display: { kind: 'vector', semanticKey: 'puzzle' } satisfies TopicVectorDisplay,
  } satisfies TopicIconDefinition,
  {
    key: 'idea',
    labelKey: 'topic.icon.idea',
    fallbackLabel: 'Идеи / Правила',
    display: { kind: 'asset', src: '/assets/third-party/fluent-emoji/lightbulb/3d.png' } satisfies TopicAssetDisplay,
  } satisfies TopicIconDefinition,
] as const satisfies readonly TopicIconDefinition[];

// ---------------------------------------------------------------------------
// Internal Lookup Map
// ---------------------------------------------------------------------------

const TOPIC_ICON_MAP: ReadonlyMap<TopicIconKey, TopicIconDefinition> = new Map(
  TOPIC_ICONS.map((def) => [def.key, def]),
);

// ---------------------------------------------------------------------------
// Lookup API
// ---------------------------------------------------------------------------

/**
 * Runtime type guard — returns `true` if `key` is a valid {@link TopicIconKey}.
 *
 * Use when parsing raw strings from external sources (API responses,
 * URL parameters, database rows).
 */
export function isTopicIconKey(key: unknown): key is TopicIconKey {
  return typeof key === 'string' && TOPIC_ICON_MAP.has(key as TopicIconKey);
}

/**
 * Deterministic lookup for compile-time typed keys.
 *
 * When the caller already holds a `TopicIconKey`, this function always
 * returns a definition. Throws if the registry is corrupted.
 *
 * @throws {Error} If the key is missing from the registry.
 */
export function getTopicIcon(key: TopicIconKey): TopicIconDefinition {
  const def = TOPIC_ICON_MAP.get(key);
  if (!def) {
    throw new Error(
      `[topicIconRegistry] Internal error: key "${key}" is a valid TopicIconKey ` +
      `but has no registry entry. The registry is corrupted.`,
    );
  }
  return def;
}

/**
 * Safe lookup for unparsed / external data.
 *
 * Returns the definition if `key` is a valid {@link TopicIconKey},
 * otherwise returns `undefined`. Validates via {@link isTopicIconKey}
 * before accessing the map — no blind casting.
 */
export function getTopicIconSafe(key: string | null | undefined): TopicIconDefinition | undefined {
  if (key == null || !isTopicIconKey(key)) return undefined;
  return TOPIC_ICON_MAP.get(key);
}

/**
 * Returns all valid icon keys in insertion order (new snapshot per call).
 */
export function getAllTopicIconKeys(): readonly TopicIconKey[] {
  return TOPIC_ICONS.map((def) => def.key);
}

/**
 * Returns all icon definitions in insertion order.
 */
export function getAllTopicIconDefinitions(): readonly TopicIconDefinition[] {
  return TOPIC_ICONS;
}
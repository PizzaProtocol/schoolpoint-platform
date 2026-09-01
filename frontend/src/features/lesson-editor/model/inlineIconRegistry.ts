/**
 * Inline icon registry for the lesson editor.
 *
 * Provides a curated set of Microsoft Fluent Emoji 3D icons that can be
 * inserted inline within text content. Each icon has an ID, label, and
 * asset path pointing to the locally stored PNG files.
 */

export interface InlineIconDefinition {
  /** Stable ID used in the AST (kebab-case). */
  id: string;
  /** Russian display label. */
  label: string;
  /** Relative path to the PNG asset from the public root. */
  asset: string;
}

/**
 * Curated icons available for inline insertion. IDs match the folder name
 * under `public/assets/third-party/fluent-emoji/`.
 */
export const INLINE_ICONS: InlineIconDefinition[] = [
  { id: 'lightbulb',       label: 'Лампочка',           asset: '/assets/third-party/fluent-emoji/lightbulb/3d.png' },
  { id: 'warning',         label: 'Предупреждение',     asset: '/assets/third-party/fluent-emoji/warning/3d.png' },
  { id: 'star',            label: 'Звезда',             asset: '/assets/third-party/fluent-emoji/star/3d.png' },
  { id: 'target',          label: 'Цель',               asset: '/assets/third-party/fluent-emoji/target/3d.png' },
  { id: 'brain',           label: 'Мозг',               asset: '/assets/third-party/fluent-emoji/brain/3d.png' },
  { id: 'magnifying-glass', label: 'Лупа',             asset: '/assets/third-party/fluent-emoji/magnifying-glass/3d.png' },
  { id: 'check-mark',      label: 'Галочка',            asset: '/assets/third-party/fluent-emoji/check-mark/3d.png' },
  { id: 'question-mark',   label: 'Вопрос',             asset: '/assets/third-party/fluent-emoji/question-mark/3d.png' },
  { id: 'speech-balloon',  label: 'Речевой пузырь',     asset: '/assets/third-party/fluent-emoji/speech-balloon/3d.png' },
  { id: 'pushpin',         label: 'Булавка',            asset: '/assets/third-party/fluent-emoji/pushpin/3d.png' },
];

const INLINE_ICON_MAP = new Map<string, InlineIconDefinition>(
  INLINE_ICONS.map((def) => [def.id, def]),
);

/** Lookup an icon by ID; returns undefined if not found. */
export function getInlineIcon(id: string): InlineIconDefinition | undefined {
  return INLINE_ICON_MAP.get(id);
}

/** Runtime type guard — returns true if `id` is a valid inline icon ID. */
export function isInlineIconId(id: string): boolean {
  return INLINE_ICON_MAP.has(id);
}

/**
 * Callout block variant registry.
 *
 * Each variant maps to a Microsoft Fluent Emoji 3D icon and a Russian label.
 * Icons are stored locally under `public/assets/third-party/fluent-emoji/`
 * (MIT License — Microsoft Corporation).
 */

export const CALLOUT_VARIANTS = [
  'idea',
  'warning',
  'important',
  'goal',
  'remember',
  'attention',
  'rule',
  'question',
  'tip',
  'main',
] as const;

export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

export interface CalloutVariantDefinition {
  /** Russian display label for the variant. */
  label: string;
  /** Relative path to the PNG asset from the public root. */
  asset: string;
}

/**
 * Closed registry of all callout variants. Each key is a `CalloutVariant`
 * literal; the value carries the display label and the local asset path.
 */
export const CALLOUT_DEFINITIONS: Record<CalloutVariant, CalloutVariantDefinition> = {
  idea:       { label: 'Идея',       asset: '/assets/third-party/fluent-emoji/lightbulb/3d.png' },
  warning:    { label: 'Внимание',   asset: '/assets/third-party/fluent-emoji/warning/3d.png' },
  important:  { label: 'Важно',      asset: '/assets/third-party/fluent-emoji/star/3d.png' },
  goal:       { label: 'Цель',       asset: '/assets/third-party/fluent-emoji/target/3d.png' },
  remember:   { label: 'Запомни',    asset: '/assets/third-party/fluent-emoji/brain/3d.png' },
  attention:  { label: 'Обрати внимание', asset: '/assets/third-party/fluent-emoji/magnifying-glass/3d.png' },
  rule:       { label: 'Правило',    asset: '/assets/third-party/fluent-emoji/check-mark/3d.png' },
  question:   { label: 'Вопрос',     asset: '/assets/third-party/fluent-emoji/question-mark/3d.png' },
  tip:        { label: 'Совет',      asset: '/assets/third-party/fluent-emoji/speech-balloon/3d.png' },
  main:       { label: 'Главное',    asset: '/assets/third-party/fluent-emoji/pushpin/3d.png' },
};

/** Default variant when creating a new callout block. */
export const DEFAULT_CALLOUT_VARIANT: CalloutVariant = 'idea';

/**
 * Runtime type guard — returns true if `value` is a valid `CalloutVariant`.
 */
export function isCalloutVariant(value: unknown): value is CalloutVariant {
  return typeof value === 'string' && (CALLOUT_VARIANTS as readonly string[]).includes(value);
}

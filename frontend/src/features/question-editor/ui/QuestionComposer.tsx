/**
 * Re-export for architectural consistency.
 * Source of truth: src/features/content-studio/exercises/components/QuestionComposer.tsx
 * Contains fixes: sentenceTokens cleanup on type switch, previewMode save block, SSOT comment,
 * sentenceTokens prop in AnswerPanel, right-panel canonical display, WYSIWYG SentenceBuilderEditor,
 * explanation block adapted for SENTENCE_BUILDER (text placeholder, standard font, no math hint).
 */
export { QuestionComposer, default } from '@/features/content-studio/exercises/components/QuestionComposer';
export type { SentenceToken } from '@/entities/question/model/types';

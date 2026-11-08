import {
  TextFields as TextFieldsIcon,
  Title as TitleIcon,
  FormatQuote as FormatQuoteIcon,
  Lightbulb as LightbulbIcon,
  HorizontalRule as HorizontalRuleIcon,
  Functions as FunctionsIcon,
  Input as InputIcon,
  HelpOutline as QuestionMarkIcon,
  YouTube as YouTubeIcon,
  Image as ImageIcon,
  GraphicEq as GraphicEqIcon,
  PictureAsPdf as PictureAsPdfIcon,
  MenuBook as MenuBookIcon,
  StickyNote2Outlined as StickyNote2OutlinedIcon,
} from '@mui/icons-material';

import type { BlockToolDefinition, BlockToolCategory, EditorContext } from './blockToolTypes';

// ---------------------------------------------------------------------------
// Category metadata
// ---------------------------------------------------------------------------

export const BLOCK_TOOL_CATEGORIES: Record<
  BlockToolCategory,
  { labelKey: string; fallbackLabel: string }
> = {
  CONTENT: {
    labelKey: 'editor.category.content',
    fallbackLabel: 'Основное содержание',
  },
  INTERACTIVE: {
    labelKey: 'editor.category.interactive',
    fallbackLabel: 'Интерактив',
  },
  MEDIA: {
    labelKey: 'editor.category.media',
    fallbackLabel: 'Медиа',
  },
  SPECIAL: {
    labelKey: 'editor.category.special',
    fallbackLabel: 'Специализированное',
  },
};

/** All editor contexts — used as a shorthand in block definitions. */
const ALL_CONTEXTS: readonly EditorContext[] = ['LESSON', 'TASK', 'EXERCISE', 'QUESTION'];
const TASK_CONTEXTS: readonly EditorContext[] = ['TASK', 'EXERCISE', 'QUESTION'];
const EXERCISE_CONTEXTS: readonly EditorContext[] = ['TASK', 'EXERCISE'];

// ---------------------------------------------------------------------------
// Registry — single source of truth
// ---------------------------------------------------------------------------

/**
 * Ordered list of every block tool available in the platform.
 *
 * The array order defines the menu rendering order. Categories are ordered
 * CONTENT → INTERACTIVE → MEDIA → SPECIAL; within each category the order
 * matches this array.
 *
 * This registry knows NOTHING about React Flow, DOM nodes, or canvas
 * positions. It only describes: "this tool exists, here is its icon and
 * label."
 */
export const BLOCK_TOOL_REGISTRY: readonly BlockToolDefinition[] = [
  // ── CONTENT ──────────────────────────────────────────────
  {
    key: 'TEXT',
    labelKey: 'editor.block.text.title',
    fallbackLabel: 'Текст',
    descriptionKey: 'editor.block.text.description',
    fallbackDescription: 'Обычный текстовый блок',
    icon: TextFieldsIcon,
    category: 'CONTENT',
    contexts: ALL_CONTEXTS,
    keywords: ['текст', 'абзац', 'параграф', 'text', 'p', 'статья', 'описание'],
  },
  {
    key: 'HEADING',
    labelKey: 'editor.block.heading.title',
    fallbackLabel: 'Заголовок',
    descriptionKey: 'editor.block.heading.description',
    fallbackDescription: 'Заголовок секции или темы',
    icon: TitleIcon,
    category: 'CONTENT',
    contexts: ALL_CONTEXTS,
    keywords: ['заголовок', 'название', 'header', 'heading', 'h1', 'h2', 'h3', 'title'],
  },
  {
    key: 'QUOTE',
    labelKey: 'editor.block.quote.title',
    fallbackLabel: 'Цитата',
    descriptionKey: 'editor.block.quote.description',
    fallbackDescription: 'Цитата или правило',
    icon: FormatQuoteIcon,
    category: 'CONTENT',
    contexts: ALL_CONTEXTS,
    keywords: ['цитата', 'правило', 'quote', 'blockquote', 'выдержка'],
  },
  {
    key: 'IMPORTANT',
    labelKey: 'editor.block.important.title',
    fallbackLabel: 'Важно',
    descriptionKey: 'editor.block.important.description',
    fallbackDescription: 'Блок привлечения внимания',
    icon: LightbulbIcon,
    category: 'CONTENT',
    contexts: ALL_CONTEXTS,
    keywords: ['важно', 'внимание', 'заметка', 'important', 'note', 'highlight', 'акцент'],
  },
  {
    key: 'STICKY_NOTE',
    labelKey: 'editor.block.stickyNote.title',
    fallbackLabel: 'Стикер',
    descriptionKey: 'editor.block.stickyNote.description',
    fallbackDescription: 'Заметка с текстом и выбором цвета',
    icon: StickyNote2OutlinedIcon,
    category: 'CONTENT',
    contexts: ['LESSON'],
    keywords: ['стикер', 'заметка', 'стикеры', 'note', 'sticky'],
  },
  {
    key: 'DIVIDER',
    labelKey: 'editor.block.divider.title',
    fallbackLabel: 'Разделитель',
    descriptionKey: 'editor.block.divider.description',
    fallbackDescription: 'Горизонтальная черта',
    icon: HorizontalRuleIcon,
    category: 'CONTENT',
    contexts: ALL_CONTEXTS,
    keywords: ['разделитель', 'черта', 'линия', 'divider', 'separator', 'line', 'hr'],
  },

  // ── INTERACTIVE ──────────────────────────────────────────
  {
    key: 'ANSWER_INPUT',
    labelKey: 'editor.block.answer.title',
    fallbackLabel: 'Поле ответа',
    descriptionKey: 'editor.block.answer.description',
    fallbackDescription: 'Поле ввода ответа для ученика',
    icon: InputIcon,
    category: 'INTERACTIVE',
    contexts: TASK_CONTEXTS,
    keywords: ['ответ', 'ввод', 'интерактив', 'поле', 'ученик', 'input', 'answer', 'тест', 'форма'],
  },
  {
    key: 'NEW_QUESTION',
    labelKey: 'editor.block.question.title',
    fallbackLabel: 'Новый вопрос',
    descriptionKey: 'editor.block.question.description',
    fallbackDescription: 'Пример / условие с полем для ответа',
    icon: QuestionMarkIcon,
    category: 'INTERACTIVE',
    contexts: EXERCISE_CONTEXTS,
    keywords: ['вопрос', 'задание', 'задача', 'условие', 'question', 'task', 'exercise'],
  },

  // ── MEDIA ────────────────────────────────────────────────
  {
    key: 'IMAGE',
    labelKey: 'editor.block.image.title',
    fallbackLabel: 'Изображение',
    descriptionKey: 'editor.block.image.description',
    fallbackDescription: 'Картинка или схема',
    icon: ImageIcon,
    category: 'MEDIA',
    contexts: ALL_CONTEXTS,
    keywords: ['изображение', 'картинка', 'фото', 'схема', 'рисунок', 'иллюстрация', 'image', 'picture', 'photo'],
  },
  {
    key: 'AUDIO',
    labelKey: 'editor.block.audio.title',
    fallbackLabel: 'Аудио',
    descriptionKey: 'editor.block.audio.description',
    fallbackDescription: 'Аудиозапись для урока',
    icon: GraphicEqIcon,
    category: 'MEDIA',
    contexts: ['LESSON'],
    keywords: ['аудио', 'звук', 'запись', 'голос', 'лекция', 'аудиозапись', 'audio', 'sound', 'voice', 'recording', 'player', 'плеер'],
  },
  {
    key: 'PDF',
    labelKey: 'editor.block.pdf.title',
    fallbackLabel: 'PDF',
    descriptionKey: 'editor.block.pdf.description',
    fallbackDescription: 'PDF-документ для урока',
    icon: PictureAsPdfIcon,
    category: 'MEDIA',
    contexts: ['LESSON'],
    keywords: ['pdf', 'пдф', 'документ', 'документация', 'файл', 'книга', 'учебник', 'document', 'file', 'book'],
  },
  {
    key: 'EPUB',
    labelKey: 'editor.block.epub.title',
    fallbackLabel: 'EPUB',
    descriptionKey: 'editor.block.epub.description',
    fallbackDescription: 'Электронная книга для урока',
    icon: MenuBookIcon,
    category: 'MEDIA',
    contexts: ['LESSON'],
    keywords: ['epub', 'епаб', 'книга', 'учебник', 'чтение', 'ebook', 'book', 'read', 'читать'],
  },
  {
    key: 'YOUTUBE',
    labelKey: 'editor.block.youtube.title',
    fallbackLabel: 'YouTube',
    descriptionKey: 'editor.block.youtube.description',
    fallbackDescription: 'Встраиваемое видео',
    icon: YouTubeIcon,
    category: 'MEDIA',
    contexts: ALL_CONTEXTS,
    keywords: ['видео', 'ролик', 'ютуб', 'youtube', 'video', 'плеер', 'запись'],
  },

  // ── SPECIAL ──────────────────────────────────────────────
  {
    key: 'MATH',
    labelKey: 'editor.block.math.title',
    fallbackLabel: 'Математика',
    descriptionKey: 'editor.block.math.description',
    fallbackDescription: 'LaTeX / математическая формула',
    icon: FunctionsIcon,
    category: 'SPECIAL',
    contexts: ALL_CONTEXTS,
    keywords: ['математика', 'формула', 'latex', 'уравнение', 'символ', 'math', 'дробь', 'интеграл', 'корень'],
  },
  {
    key: 'QUESTION_REFERENCE',
    labelKey: 'editor.block.questionReference.title',
    fallbackLabel: 'Вопрос из упражнения',
    descriptionKey: 'editor.block.questionReference.description',
    fallbackDescription: 'Ссылка на вопрос из упражнения',
    icon: QuestionMarkIcon,
    category: 'INTERACTIVE',
    contexts: ['LESSON'],
    keywords: ['вопрос', 'упражнение', 'question', 'exercise', 'activity', 'ссылка', 'reference', 'single choice', 'выбор ответа'],
  },
] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns block tools available for the given editor context.
 *
 * A block is available if its `contexts` array includes the given context.
 */
export function getBlocksForContext(context: EditorContext): readonly BlockToolDefinition[] {
  return BLOCK_TOOL_REGISTRY.filter((def) => def.contexts.includes(context));
}

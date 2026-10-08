import type { ActivityType, ContentDifficulty } from '../types/Activity';
import type { QuestionType, InputType } from '../../questions/types/Question';

export const ACTIVITY_TYPE_OPTIONS: {
  value: ActivityType;
  label: string;
}[] = [
  { value: 'QUIZ', label: 'Тест' },
  { value: 'MEDIA', label: 'Медиа' },
  { value: 'TASK', label: 'Задание' },
  { value: 'ASSIGNMENT', label: 'Проверочная работа' },
  { value: 'VIDEO', label: 'Видео' },
  { value: 'DOCUMENT', label: 'Документ' },
  { value: 'FLASHCARDS', label: 'Карточки' },
  { value: 'GAME', label: 'Игра' },
  { value: 'SIMULATION', label: 'Симуляция' },
];

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  QUIZ: 'Тест',
  MEDIA: 'Медиа',
  TASK: 'Задание',
  ASSIGNMENT: 'Проверочная работа',
  VIDEO: 'Видео',
  DOCUMENT: 'Документ',
  FLASHCARDS: 'Карточки',
  GAME: 'Игра',
  SIMULATION: 'Симуляция',
};

export const DIFFICULTY_OPTIONS: { value: ContentDifficulty; label: string }[] = [
  { value: 'EASY', label: 'Лёгкая' },
  { value: 'MEDIUM', label: 'Средняя' },
  { value: 'HARD', label: 'Сложная' },
];

export const DIFFICULTY_LABELS: Record<ContentDifficulty, string> = {
  EASY: 'Лёгкая',
  MEDIUM: 'Средняя',
  HARD: 'Сложная',
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'Один правильный',
  MULTIPLE_CHOICE: 'Несколько правильных',
  TRUE_FALSE: 'Верно/Неверно',
  SHORT_TEXT: 'Короткий текст',
  NUMBER: 'Числовой ответ',
  INPUT: 'Поле ввода',
  MATCHING: 'Соответствие',
  ORDERING: 'Порядок',
  EXPRESSION: 'Математическое выражение',
  FILL_IN_BLANKS: 'Заполнить пропуски',
  FILL_GAPS: 'Заполнить пропуски',
  INTERACTIVE_PDF: 'Интерактивный PDF',
  INTERACTIVE_IMAGE: 'Интерактивное изображение',
  SENTENCE_BUILDER: 'Собрать предложение',
};

export const INPUT_TYPE_OPTIONS: { value: InputType; label: string }[] = [
  { value: 'TEXT', label: 'Текст' },
  { value: 'NUMBER', label: 'Число' },
  { value: 'DECIMAL', label: 'Десятичное число' },
];

export const INPUT_TYPE_LABELS: Record<InputType, string> = {
  TEXT: 'Текст',
  NUMBER: 'Число',
  DECIMAL: 'Десятичное число',
};

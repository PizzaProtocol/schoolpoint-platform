import type { SentenceToken } from '@/entities/question/model/types';

/**
 * Токенизирует предложение по пробелам согласно MVP-контракту.
 * Пунктуация остается частью токена.
 */
export function tokenizeSentence(text: string): SentenceToken[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.map((word) => ({
    id: crypto.randomUUID(),
    text: word,
  }));
}

export type TokenValidationError = 'MIN_TOKENS' | 'EMPTY_TOKEN' | 'DUPLICATE_ID';

export function validateSentenceTokens(tokens: SentenceToken[]): {
  isValid: boolean;
  errors: TokenValidationError[];
} {
  const errors: TokenValidationError[] = [];

  if (!tokens || tokens.length < 2) {
    errors.push('MIN_TOKENS');
  }

  const hasEmpty = tokens.some((t) => !t.text || t.text.trim().length === 0);
  if (hasEmpty) {
    errors.push('EMPTY_TOKEN');
  }

  const ids = tokens.map((t) => t.id);
  const hasDuplicates = new Set(ids).size !== ids.length;
  if (hasDuplicates) {
    errors.push('DUPLICATE_ID');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Fisher-Yates shuffle. Возвращает новый массив, не мутирует оригинальный.
 * Гарантирует результат, отличный от исходного порядка (для массивов из 2+ элементов).
 */
export function shuffleTokens(tokens: SentenceToken[]): SentenceToken[] {
  if (tokens.length < 2) return [...tokens];

  let result: SentenceToken[];
  let attempts = 0;

  do {
    result = [...tokens];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    attempts++;
  } while (
    result.every((t, i) => t.id === tokens[i].id) &&
    attempts < 10
  );

  if (result.every((t, i) => t.id === tokens[i].id)) {
    [result[0], result[1]] = [result[1], result[0]];
  }

  return result;
}

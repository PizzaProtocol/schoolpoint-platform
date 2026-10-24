import type { ContentBlock } from '../../questions/types/Question';

export interface SplitTextResult {
  before: string;
  gap: string;
  after: string;
}

export function splitTextForGap(text: string, start: number, end: number): SplitTextResult {
  return {
    before: text.slice(0, start),
    gap: text.slice(start, end),
    after: text.slice(end),
  };
}

export interface MakeGapResult {
  blocks: ContentBlock[];
  placeholderId: string;
  correctAnswer: string;
}

export function makeGap(
  contentBlocks: ContentBlock[],
  blockId: string,
  start: number,
  end: number,
): MakeGapResult | null {
  const blockIndex = contentBlocks.findIndex((b) => b.id === blockId);
  if (blockIndex === -1) return null;

  const block = contentBlocks[blockIndex];
  if (block.type !== 'text') return null;
  if (start < 0 || end > block.value.length || start >= end) return null;

  const { before, gap, after } = splitTextForGap(block.value, start, end);
  if (!gap) return null;

  const placeholderId = crypto.randomUUID();
  const newBlocks: ContentBlock[] = [];

  if (before) {
    newBlocks.push({ type: 'text', id: crypto.randomUUID(), value: before });
  }

  newBlocks.push({
    type: 'answer_placeholder',
    id: placeholderId,
    expectedType: 'TEXT',
    // Исходный текст пропуска: восстановление предложения при удалении
    // пропуска опирается на него, а не на «правильный ответ» (который автор
    // может изменить). В payload не попадает.
    sourceText: gap,
  });

  if (after) {
    newBlocks.push({ type: 'text', id: crypto.randomUUID(), value: after });
  }

  const result = [...contentBlocks];
  result.splice(blockIndex, 1, ...newBlocks);

  return {
    blocks: result,
    placeholderId,
    correctAnswer: gap,
  };
}

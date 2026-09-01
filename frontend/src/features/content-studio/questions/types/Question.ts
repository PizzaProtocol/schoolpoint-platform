export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'SHORT_TEXT' | 'NUMBER' | 'INPUT' | 'MATCHING' | 'ORDERING' | 'EXPRESSION' | 'FILL_IN_BLANKS';

export type InputType = 'TEXT' | 'NUMBER' | 'DECIMAL';

export type QuestionStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export type ContentBlockType = 'text' | 'math' | 'answer_placeholder' | 'image';

export interface TextContentBlock {
  type: 'text';
  id: string;
  value: string;
}

export interface MathContentBlock {
  type: 'math';
  id: string;
  latex: string;
  displayMode?: boolean;
}

export interface AnswerPlaceholderContentBlock {
  type: 'answer_placeholder';
  id: string;
  expectedType: 'NUMBER' | 'EXPRESSION' | 'TEXT';
}

export interface ImageContentBlock {
  type: 'image';
  id: string;
  url: string;
  caption?: string;
}

export type ContentBlock = TextContentBlock | MathContentBlock | AnswerPlaceholderContentBlock | ImageContentBlock;

export function isTextBlock(b: ContentBlock): b is TextContentBlock { return b.type === 'text'; }
export function isMathBlock(b: ContentBlock): b is MathContentBlock { return b.type === 'math'; }
export function isPlaceholderBlock(b: ContentBlock): b is AnswerPlaceholderContentBlock { return b.type === 'answer_placeholder'; }
export function isImageBlock(b: ContentBlock): b is ImageContentBlock { return b.type === 'image'; }

export function isChoiceType(t: QuestionType): boolean {
  return t === 'SINGLE_CHOICE' || t === 'MULTIPLE_CHOICE' || t === 'TRUE_FALSE';
}

export interface ChoiceOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface NumberAnswerSchema {
  kind: 'number';
  correctValue: string;
}

export interface ExpressionAnswerSchema {
  kind: 'expression';
  correctLatex: string;
}

export interface FillInBlanksAnswerSchema {
  kind: 'fill_in_blanks';
  placeholders: Record<string, string>;
}

export interface ChoiceAnswerSchema {
  kind: 'choice';
  options: ChoiceOption[];
}

export type AnswerSchema = NumberAnswerSchema | ExpressionAnswerSchema | FillInBlanksAnswerSchema | ChoiceAnswerSchema;

export interface ComposedQuestionContent {
  contentBlocks: ContentBlock[];
  answerSchema: AnswerSchema;
}

/* ── Legacy types (backend-compatible serialization) ── */

export interface InputContentElement {
  type: 'TEXT' | 'INPUT' | 'MATH';
  value?: string;
  id?: string;
  position?: { x: number; y: number };
}

export interface InputDefinition {
  id: string;
  inputType: InputType;
  correctAnswers: string[];
  caseSensitive: boolean;
}

export interface InputQuestionContent {
  content: InputContentElement[];
  inputs: InputDefinition[];
}

export interface QuestionOption {
  id: string;
  text: string;
  correct: boolean;
  orderNumber: number;
}

export interface TagResponse {
  id: string;
  name: string;
  color: string;
}

export interface QuestionVersionResponse {
  id: string;
  versionNumber: number;
  title: string;
  questionText: string;
  explanation: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward: number | null;
  status: QuestionStatus;
  contentScope: string;
  subjectId: number | null;
  topicId: number | null;
  chapterId: number | null;
  version: number;
  tags: TagResponse[];
  options: QuestionOption[];
  content: InputQuestionContent | null;
  createdAt: string;
}

export interface QuestionResponse {
  id: string;
  createdBy: number;
  exerciseId: number | null;
  currentVersion: QuestionVersionResponse | null;
  publishedVersion: QuestionVersionResponse | null;
  snapshotId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  versions: QuestionVersionResponse[];
}

export interface CreateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward?: number;
  exerciseId: number;
  tagIds?: string[];
  options?: { text: string; correct: boolean; orderNumber: number }[];
  correctAnswer?: string;
  content?: InputQuestionContent;
}

export interface UpdateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward?: number;
  subjectId?: number;
  topicId?: number;
  chapterId?: number;
  tagIds?: string[];
  options?: { id?: string; text: string; correct: boolean; orderNumber: number }[];
  correctAnswer?: string;
  content?: InputQuestionContent;
  expectedVersion: number;
}

export interface SubmitInputAnswerRequest {
  questionVersionId: string;
  answers: Record<string, string>;
}

export interface InputAnswerResult {
  questionVersionId: string;
  inputResults: Record<string, boolean>;
  correct: boolean;
  earnedPoints: number;
  maxPoints: number;
}

/* ── Serialization: ComposedQuestionContent → backend format ── */

export function serializeContentBlocks(
  blocks: ContentBlock[],
  correctAnswersByPlaceholder?: Record<string, string[]>,
): InputQuestionContent {
  const content: InputContentElement[] = [];
  const inputs: InputDefinition[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case 'text':
        content.push({ type: 'TEXT', value: block.value });
        break;
      case 'math':
        content.push({ type: 'MATH', value: block.latex });
        break;
      case 'answer_placeholder':
        content.push({ type: 'INPUT', id: block.id });
        inputs.push({
          id: block.id,
          inputType: block.expectedType === 'NUMBER' ? 'NUMBER' : block.expectedType === 'EXPRESSION' ? 'TEXT' : 'TEXT',
          correctAnswers: correctAnswersByPlaceholder?.[block.id] ?? [],
          caseSensitive: false,
        });
        break;
      case 'image':
        content.push({ type: 'TEXT', value: block.caption ? `[${block.caption}]` : '' });
        break;
    }
  }

  return { content, inputs };
}

export function serializeChoiceOptions(options: ChoiceOption[]): { text: string; correct: boolean; orderNumber: number }[] {
  return options
    .filter((o) => o.text.trim())
    .map((o, i) => ({ text: o.text.trim(), correct: o.isCorrect, orderNumber: i + 1 }));
}

/* ── Deserialization: backend format → ComposedQuestionContent ── */

export function deserializeContentBlocks(
  content: InputQuestionContent | null,
  questionType: QuestionType,
): ContentBlock[] {
  if (!content?.content?.length) {
    if (questionType === 'INPUT' || questionType === 'NUMBER') {
      return [{ type: 'text', id: crypto.randomUUID(), value: '' }, { type: 'answer_placeholder', id: crypto.randomUUID(), expectedType: 'NUMBER' }];
    }
    return [{ type: 'text', id: crypto.randomUUID(), value: '' }];
  }

  const inputDefs = new Map((content.inputs ?? []).map((inp) => [inp.id, inp]));

  return content.content.map((el) => {
    switch (el.type) {
      case 'TEXT':
        return { type: 'text', id: crypto.randomUUID(), value: el.value ?? '' } as TextContentBlock;
      case 'MATH':
        return { type: 'math', id: crypto.randomUUID(), latex: el.value ?? '' } as MathContentBlock;
      case 'INPUT': {
        const def = inputDefs.get(el.id ?? '');
        return {
          type: 'answer_placeholder',
          id: el.id ?? crypto.randomUUID(),
          expectedType: def?.inputType === 'NUMBER' ? 'NUMBER' : 'TEXT',
        } as AnswerPlaceholderContentBlock;
      }
      default:
        return { type: 'text', id: crypto.randomUUID(), value: el.value ?? '' } as TextContentBlock;
    }
  });
}

export function deserializeChoiceOptions(options: QuestionOption[]): ChoiceOption[] {
  if (!options.length) {
    return [
      { id: 'opt_1', text: '', isCorrect: true },
      { id: 'opt_2', text: '', isCorrect: false },
    ];
  }
  return options.map((o) => ({
    id: o.id,
    text: o.text,
    isCorrect: o.correct,
  }));
}

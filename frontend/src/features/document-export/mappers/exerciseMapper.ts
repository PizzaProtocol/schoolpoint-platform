/**
 * Exercise → ExportDocument mapper.
 *
 * Converts exercise + questions from the backend API into the canonical
 * ExportDocument model for preview and PDF export.
 *
 * Audience filtering is applied here:
 *  - STUDENT: no correctAnswers, no isCorrect
 *  - TEACHER: correct answers shown
 */

import type { Exercise } from '../../content-studio/exercises/types/Exercise';
import type { QuestionResponse, QuestionVersionResponse } from '../../content-studio/questions/types/Question';
import type {
  ExportExerciseDocument,
  ExportQuestion,
  ExportChoiceQuestion,
  ExportOpenQuestion,
  ExportInputQuestion,
  ExportMatchingQuestion,
  ExportOrderingQuestion,
  ExportChoiceLabel,
  ExportAudience,
  ExportBlockChild,
  ExportInlineNode,
} from '../types/ExportDocument';

const CHOICE_LABELS: ExportChoiceLabel[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function mapContentBlocks(
  content: {
    type: string;
    value?: string;
    id?: string;
    data?: { url?: string; videoId?: string; title?: string };
  }[] | null | undefined,
  inputs?: { id: string; inputType: string; correctAnswers: string[] }[],
  audience?: ExportAudience,
): ExportBlockChild[] {
  if (!content?.length) return [];
  const nodes: ExportInlineNode[] = [];
  for (const el of content) {
    if (el.type === 'TEXT' && el.value) {
      nodes.push({ type: 'text', text: el.value });
    } else if (el.type === 'MATH' && el.value) {
      nodes.push({ type: 'math', latex: el.value });
    } else if (el.type === 'YOUTUBE' && el.data) {
      nodes.push({
        type: 'youtube',
        url: el.data.url,
        videoId: el.data.videoId,
        title: el.data.title,
      });
    } else if (el.type === 'INPUT' && el.id) {
      const inputDef = inputs?.find((inp) => inp.id === el.id);
      const expectedType = inputDef?.inputType ?? 'TEXT';
      let correctAnswer: string | undefined;
      if (audience === 'TEACHER' && inputDef?.correctAnswers?.length) {
        correctAnswer = inputDef.correctAnswers.join(', ');
      }
      nodes.push({ type: 'input', inputId: el.id, expectedType, correctAnswer });
    }
  }
  if (nodes.length === 0) return [];
  return [{ type: 'paragraph', children: nodes }];
}

function mapChoiceQuestion(
  version: QuestionVersionResponse,
  index: number,
  audience: ExportAudience,
): ExportChoiceQuestion {
  const filteredOptions = (version.options ?? []).filter((o) => o.text.trim());
  const options = filteredOptions.map((o, i) => ({
    label: CHOICE_LABELS[i] ?? `Z${i}`,
    text: o.text,
  }));

  const q: ExportChoiceQuestion = {
    type: 'choice',
    id: version.id,
    index,
    content: mapContentBlocks([{ type: 'TEXT', value: version.questionText }]),
    options,
  };

  if (audience === 'TEACHER') {
    q.correctIndices = filteredOptions
      .map((o, i) => (o.correct ? i : -1))
      .filter((i) => i >= 0);
  }

  return q;
}

function mapOpenQuestion(
  version: QuestionVersionResponse,
  index: number,
  audience: ExportAudience,
): ExportOpenQuestion {
  const q: ExportOpenQuestion = {
    type: 'open',
    id: version.id,
    index,
    content: mapContentBlocks([{ type: 'TEXT', value: version.questionText }]),
  };

  if (audience === 'TEACHER') {
    q.correctAnswer = version.options?.[0]?.text ?? '';
  }

  return q;
}

function mapInputQuestion(
  version: QuestionVersionResponse,
  index: number,
  audience: ExportAudience,
): ExportInputQuestion {
  const content = version.content;
  const inputFields = (content?.inputs ?? []).map((inp) => ({
    placeholderId: inp.id,
    expectedType: inp.inputType,
  }));

  const q: ExportInputQuestion = {
    type: 'input',
    id: version.id,
    index,
    content: mapContentBlocks(content?.content, content?.inputs, audience),
    inputFields,
  };

  if (audience === 'TEACHER') {
    const correctAnswersByPlaceholder: Record<string, string> = {};
    for (const inp of content?.inputs ?? []) {
      if (inp.correctAnswers.length > 0) {
        correctAnswersByPlaceholder[inp.id] = inp.correctAnswers.join(', ');
      }
    }
    q.correctAnswersByPlaceholder = correctAnswersByPlaceholder;
  }

  return q;
}

function mapMatchingQuestion(
  version: QuestionVersionResponse,
  index: number,
  audience: ExportAudience,
): ExportMatchingQuestion {
  const lefts = (version.options ?? []).filter((_, i) => i % 2 === 0);
  const rights = (version.options ?? []).filter((_, i) => i % 2 === 1);

  const pairs = lefts.map((l, i) => ({
    leftId: l.id,
    leftText: l.text,
    rightId: rights[i]?.id ?? '',
    rightText: rights[i]?.text ?? '',
  }));

  const q: ExportMatchingQuestion = {
    type: 'matching',
    id: version.id,
    index,
    content: mapContentBlocks([{ type: 'TEXT', value: version.questionText }]),
    pairs,
  };

  if (audience === 'TEACHER') {
    q.correctPairs = pairs.map((p) => ({ leftId: p.leftId, rightId: p.rightId }));
  }

  return q;
}

function mapOrderingQuestion(
  version: QuestionVersionResponse,
  index: number,
  audience: ExportAudience,
): ExportOrderingQuestion {
  const items = (version.options ?? []).map((o) => ({
    id: o.id,
    text: o.text,
  }));

  const q: ExportOrderingQuestion = {
    type: 'ordering',
    id: version.id,
    index,
    content: mapContentBlocks([{ type: 'TEXT', value: version.questionText }]),
    items,
  };

  if (audience === 'TEACHER') {
    q.correctOrder = items.map((i) => i.id);
  }

  return q;
}

function mapQuestion(
  qr: QuestionResponse,
  index: number,
  audience: ExportAudience,
): ExportQuestion | null {
  const version = qr.currentVersion ?? qr.publishedVersion;
  if (!version) return null;

  switch (version.questionType) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
    case 'TRUE_FALSE':
      return mapChoiceQuestion(version, index, audience);
    case 'SHORT_TEXT':
    case 'NUMBER':
    case 'EXPRESSION':
      return mapOpenQuestion(version, index, audience);
    case 'INPUT':
      return mapInputQuestion(version, index, audience);
    case 'MATCHING':
      return mapMatchingQuestion(version, index, audience);
    case 'ORDERING':
      return mapOrderingQuestion(version, index, audience);
    case 'FILL_IN_BLANKS':
    case 'FILL_GAPS':
      return mapInputQuestion(version, index, audience);
    default:
      return null;
  }
}

/**
 * Map an exercise + its questions into the canonical ExportDocument.
 *
 * @param exercise - Exercise metadata from the API
 * @param questions - Questions loaded via questionsApi.listByExercise
 * @param audience - TEACHER (with answers) or STUDENT (without)
 */
export function mapExerciseToExportDocument(
  exercise: Exercise,
  questions: QuestionResponse[],
  audience: ExportAudience,
): ExportExerciseDocument {
  const mappedQuestions: ExportQuestion[] = [];
  let index = 1;

  for (const qr of questions) {
    const mapped = mapQuestion(qr, index, audience);
    if (mapped) {
      mappedQuestions.push(mapped);
      index++;
    }
  }

  return {
    kind: 'exercise',
    title: exercise.title,
    description: exercise.description ?? undefined,
    exerciseType: exercise.exerciseType,
    questions: mappedQuestions,
  };
}

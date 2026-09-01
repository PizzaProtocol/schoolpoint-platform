import type { InputType } from '../../content-studio/questions/types/Question';
import type { BlockChildNode } from '../../lesson-editor/model/types';

export type { InlineAnswerNode, AnswerInputType } from '../../lesson-editor/model/types';

export type TaskNodeType = 'TEXT' | 'MATH';

export interface TaskInputDefinition {
  id: string;
  inputType: InputType;
  correctAnswers: string[];
  caseSensitive: boolean;
  charWidth?: number;
}

export interface TaskTextNode {
  id: string;
  type: 'TEXT';
  position: { x: number; y: number };
  width?: number;
  height?: number;
  data: {
    children: BlockChildNode[];
    /** ID of the MATH node this TEXT belongs to (for question grouping). */
    parentQuestionId?: string;
  };
}

export interface TaskMathNode {
  id: string;
  type: 'MATH';
  position: { x: number; y: number };
  width?: number;
  height?: number;
  data: { value: string };
}

export type TaskNode = TaskTextNode | TaskMathNode;

export interface TaskEditorDocument {
  questionId: string | null;
  versionId: string | null;
  expectedVersion: number;
  title: string;
  questionText: string;
  explanation: string;
  nodes: TaskNode[];
  inputs: TaskInputDefinition[];
}

export function createEmptyDocument(activityTitle: string): TaskEditorDocument {
  return {
    questionId: null,
    versionId: null,
    expectedVersion: 0,
    title: activityTitle,
    questionText: '',
    explanation: '',
    nodes: [],
    inputs: [],
  };
}

export function createTextNode(
  id: string,
  position: { x: number; y: number },
  children: BlockChildNode[] = [],
): TaskTextNode {
  return { id, type: 'TEXT', position, data: { children } };
}

export function createMathNode(id: string, position: { x: number; y: number }, value = ''): TaskMathNode {
  return { id, type: 'MATH', position, data: { value } };
}
